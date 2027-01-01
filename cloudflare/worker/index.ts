/* Cloudflare Worker entry point — My Cantonese Materials.
 *
 * Replaces the private Muse runtime (@hatch/space-sdk) with plain
 * Cloudflare primitives, reusing the exact same application code:
 *   - POST /api/actions  -> dispatch to server/src/actions.ts, with
 *     zod request validation, a Ctx backed by D1 (ctx.db), blob
 *     storage (ctx.blobs: R2 if bound, otherwise a D1 table) and
 *     optional AI inference (ctx.inference).
 *   - GET  /api/blobs/*  -> generated-voice audio from R2 / D1.
 *   - everything else    -> static assets (the Vite client build).
 *
 * There is no verified Muse viewer on Cloudflare (ctx.viewer is
 * null): guests keep progress on their device, signed-in learner /
 * admin accounts work exactly as in Muse (session token in the
 * request), including the admin setup code for the first sign-in.
 */
import { drizzle } from "drizzle-orm/d1";
import { z } from "zod";
import { Actions } from "../../server/src/actions";
import type { Ctx } from "../space-sdk-shim/index";
import { ensureSchema, type D1Like } from "./schema";
interface R2Like {
  put(
    key: string,
    value: ArrayBuffer | Uint8Array,
    opts?: { httpMetadata?: { contentType?: string } },
  ): Promise<unknown>;
  get(key: string): Promise<{
    body: ReadableStream;
    httpMetadata?: { contentType?: string };
  } | null>;
}
interface AiLike {
  run(model: string, input: Record<string, unknown>): Promise<unknown>;
}
export interface Env {
  DB: D1Like;
  ASSETS: { fetch(request: Request): Promise<Response> };
  /** Optional R2 bucket for generated-voice audio. Without it, audio
   * is stored base64 in the D1 `blob_store` table (Workers + D1
   * only, no extra service to create). */
  BLOBS?: R2Like;
  /** Optional Workers AI binding (see wrangler.toml). */
  AI?: AiLike;
  /** Optional OpenAI-compatible API key (secret) for ctx.inference:
   * lesson/sentence translation, Cantonese tool refinement, admin
   * paste parsing. Without any AI configured those refinements fail
   * gracefully and the app's offline features keep working. */
  AI_API_KEY?: string;
  AI_BASE_URL?: string;
  AI_MODEL?: string;
}

const MAX_BODY_BYTES = 8 * 1024 * 1024;
const MAX_BLOB_BYTES = 1_500_000; // D1 fallback row budget (base64)

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });
}

/* ---------------- D1 schema self-repair ----------------
 * Once per isolate, before the first action/blob request: create
 * any missing table and add any missing column in place (see
 * schema.ts). This repairs a D1 database created by an earlier
 * export — e.g. one without the `admin_account` table, which broke
 * the super-admin sign-in — without touching existing rows, even
 * if the migrations step was skipped. A failure is not cached, so
 * the next request retries. */
let schemaReady: Promise<void> | null = null;
function ensureDbSchema(env: Env): Promise<void> {
  schemaReady ??= ensureSchema(env.DB).catch((error: unknown) => {
    schemaReady = null;
    throw error;
  });
  return schemaReady;
}

/* ---------------- Blob storage (generated-voice audio) ---------------- */

function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk)
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(bin);
}
function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

async function blobPut(
  env: Env,
  key: string,
  data: ArrayBuffer | Uint8Array,
  contentType: string,
): Promise<void> {
  if (env.BLOBS) {
    await env.BLOBS.put(key, data, { httpMetadata: { contentType } });
    return;
  }
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (bytes.byteLength > MAX_BLOB_BYTES)
    throw new Error(
      "Generated audio too large for D1 blob storage; bind an R2 bucket (BLOBS) in wrangler.toml.",
    );
  await ensureDbSchema(env);
  await env.DB.prepare(
    `INSERT INTO blob_store (key, content_type, data_base64, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET content_type = excluded.content_type,
       data_base64 = excluded.data_base64, created_at = excluded.created_at`,
  )
    .bind(key, contentType, bytesToBase64(bytes), Date.now())
    .run();
}

async function blobGet(env: Env, key: string): Promise<Response> {
  if (env.BLOBS) {
    const obj = await env.BLOBS.get(key);
    if (!obj) return json({ error: "Not found." }, 404);
    return new Response(obj.body, {
      headers: {
        "content-type": obj.httpMetadata?.contentType ?? "audio/mpeg",
        "cache-control": "public, max-age=31536000, immutable",
      },
    });
  }
  await ensureDbSchema(env);
  const row = await env.DB.prepare(
    "SELECT content_type, data_base64 FROM blob_store WHERE key = ?",
  )
    .bind(key)
    .first<{ content_type: string; data_base64: string }>();
  if (!row) return json({ error: "Not found." }, 404);
  return new Response(base64ToBytes(row.data_base64) as BodyInit, {
    headers: {
      "content-type": row.content_type,
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}

/* ---------------- AI inference (optional) ----------------
 * ctx.inference.complete(prompt, {schema}) as in Muse: returns a
 * value validated against the zod schema. Backends, in order:
 *   1. OpenAI-compatible chat API when AI_API_KEY is set
 *      (AI_BASE_URL / AI_MODEL configurable: OpenAI, Mistral, Groq…).
 *   2. Workers AI binding when present (AI_MODEL = @cf/… model id).
 *   3. Otherwise throws; every caller in actions.ts already falls
 *      back (offline tools, bundled translations, honest errors). */

async function inferenceComplete<T>(
  env: Env,
  prompt: string,
  opts: { schema: z.ZodType<T>; system?: string; timeout_secs?: number },
): Promise<T> {
  let jsonSchema: unknown = null;
  try {
    jsonSchema = z.toJSONSchema(opts.schema as z.ZodType);
  } catch {
    jsonSchema = null;
  }
  const instruction =
    "Answer with ONLY a JSON value" +
    (jsonSchema
      ? ` matching this JSON Schema:\n${JSON.stringify(jsonSchema)}`
      : "") +
    "\nNo markdown fences, no commentary.";
  const messages = [
    ...(opts.system ? [{ role: "system", content: opts.system }] : []),
    { role: "user", content: `${prompt}\n\n${instruction}` },
  ];
  const timeoutMs = Math.min(opts.timeout_secs ?? 60, 240) * 1000;

  let lastError: unknown = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const text = env.AI_API_KEY
        ? await openAiCompatible(env, messages, timeoutMs)
        : env.AI
          ? await workersAi(env, messages)
          : (() => {
              throw new Error(
                "AI is not configured on this deployment (set the AI_API_KEY secret or enable the Workers AI binding). Offline features keep working.",
              );
            })();
      const cleaned = text
        .trim()
        .replace(/^```(?:json)?\s*/i, "")
        .replace(/\s*```$/, "");
      return opts.schema.parse(JSON.parse(cleaned));
    } catch (error) {
      lastError = error;
      if (!env.AI_API_KEY && !env.AI) break; // not configured: no retry
      messages.push({
        role: "user",
        content:
          "Your previous answer was not valid JSON for the schema. Reply again with ONLY the JSON value.",
      });
    }
  }
  throw lastError instanceof Error ? lastError : new Error(String(lastError));
}

async function openAiCompatible(
  env: Env,
  messages: { role: string; content: string }[],
  timeoutMs: number,
): Promise<string> {
  const base = (env.AI_BASE_URL || "https://api.openai.com/v1").replace(
    /\/$/,
    "",
  );
  const res = await fetch(`${base}/chat/completions`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${env.AI_API_KEY}`,
    },
    body: JSON.stringify({
      model: env.AI_MODEL || "gpt-4o-mini",
      messages,
      response_format: { type: "json_object" },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok)
    throw new Error(`AI provider error (HTTP ${res.status}).`);
  const data = (await res.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const content = data.choices?.[0]?.message?.content;
  if (!content) throw new Error("AI provider returned no content.");
  return content;
}

async function workersAi(
  env: Env,
  messages: { role: string; content: string }[],
): Promise<string> {
  const model = env.AI_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
  const out = (await env.AI!.run(model, { messages })) as {
    response?: string;
  };
  if (!out?.response) throw new Error("Workers AI returned no content.");
  return out.response;
}

/* ---------------- Action dispatch ---------------- */

function makeCtx(env: Env): Ctx {
  const db = drizzle(env.DB as never);
  return {
    viewer: null,
    db: () => db as never,
    blobs: {
      put: (key, data, opts) =>
        blobPut(env, key, data, opts?.contentType ?? "application/octet-stream"),
      getUrl: async (key) => `/api/blobs/${encodeURIComponent(key)}`,
    },
    inference: {
      complete: (prompt, opts) => inferenceComplete(env, prompt, opts),
    },
  };
}

async function handleAction(request: Request, env: Env): Promise<Response> {
  if (request.method !== "POST")
    return json({ error: "Method not allowed." }, 405);
  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES)
    return json({ error: "Request too large." }, 413);
  let body: { action?: unknown; args?: unknown };
  try {
    body = JSON.parse(raw) as typeof body;
  } catch {
    return json({ error: "Invalid JSON body." }, 400);
  }
  const name = typeof body.action === "string" ? body.action : "";
  const def = (Actions as Record<string, (typeof Actions)[keyof typeof Actions]>)[
    name
  ];
  if (!def) return json({ error: `Unknown action: ${name}` }, 404);
  let args: unknown;
  try {
    args = def.request.parse(body.args ?? {});
  } catch (error) {
    const message =
      error instanceof z.ZodError
        ? error.issues
            .map((i) => `${i.path.join(".") || "request"}: ${i.message}`)
            .join("; ")
        : "Invalid request.";
    return json({ error: message }, 400);
  }
  try {
    await ensureDbSchema(env);
    const result = await def.handler(makeCtx(env), args as never);
    // Validate the response shape when possible; never break a
    // working action over a schema drift — log and return as-is.
    const checked = def.response.safeParse(result);
    if (!checked.success)
      console.error(`Response schema mismatch in ${name}:`, checked.error);
    return json({ result: checked.success ? checked.data : result });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Unexpected server error.";
    console.error(`Action ${name} failed:`, error);
    return json({ error: message }, 400);
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/api/actions") return handleAction(request, env);
    if (url.pathname.startsWith("/api/blobs/")) {
      if (request.method !== "GET" && request.method !== "HEAD")
        return json({ error: "Method not allowed." }, 405);
      const key = decodeURIComponent(url.pathname.slice("/api/blobs/".length));
      if (!key || key.includes(".."))
        return json({ error: "Not found." }, 404);
      return blobGet(env, key);
    }
    if (url.pathname.startsWith("/api/"))
      return json({ error: "Not found." }, 404);
    return env.ASSETS.fetch(request);
  },
};
