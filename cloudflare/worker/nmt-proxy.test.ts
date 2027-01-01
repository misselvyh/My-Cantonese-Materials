/* HY-MT download proxy + CSP guard (Lam, 2027-01-01): on the
 * deployed Cloudflare copy the model download failed with a
 * bare "Failed to fetch" and all six files stayed missing.
 * These tests pin the fix: same-origin /api/nmt-model/<file>
 * streaming from Hugging Face (allowlist only, Range forwarded
 * for resume, exact upstream status on failure), and a CSP
 * whose connect-src allows huggingface.co + redirect CDNs,
 * identical in the Worker and in cloudflare/public/_headers.
 * Run: bun test cloudflare/worker/nmt-proxy.test.ts */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  CONTENT_SECURITY_POLICY,
  NMT_MODEL_FILES,
  handleNmtModelProxy,
  nmtUpstreamUrl,
  withSecurityHeaders,
} from "./nmt-proxy";

const root = join(import.meta.dir, "..", "..");
const req = (path: string, init: RequestInit = {}) =>
  new Request(`https://my-cantonese-materials.edu-lang.workers.dev${path}`, init);

describe("nmt model proxy", () => {
  test("allowlist is exactly the six HY-MT files", () => {
    expect([...NMT_MODEL_FILES]).toEqual([
      "config.json",
      "generation_config.json",
      "tokenizer_config.json",
      "tokenizer.json",
      "onnx/model_q4.onnx",
      "onnx/model_q4.onnx_data",
    ]);
    for (const file of NMT_MODEL_FILES)
      expect(nmtUpstreamUrl(file)).toBe(
        `https://huggingface.co/onnx-community/HY-MT1.5-1.8B-ONNX/resolve/main/${file}`,
      );
  });

  test("non-model paths are not handled", async () => {
    expect(await handleNmtModelProxy(req("/api/actions"))).toBeNull();
    expect(await handleNmtModelProxy(req("/"))).toBeNull();
  });

  test("unknown file is 404, never an open proxy", async () => {
    let called = false;
    const res = await handleNmtModelProxy(req("/api/nmt-model/%2e%2e%2fsecret"), async () => {
      called = true;
      return new Response("x");
    });
    expect(res?.status).toBe(404);
    expect(called).toBe(false);
  });

  test("streams upstream body and forwards Range for resume", async () => {
    let seenUrl = "";
    let seenRange = "";
    const res = await handleNmtModelProxy(
      req("/api/nmt-model/onnx/model_q4.onnx_data", {
        headers: { range: "bytes=1000-" },
      }),
      async (url, init) => {
        seenUrl = url;
        seenRange = (init?.headers as Record<string, string>).range;
        return new Response("partial", {
          status: 206,
          headers: {
            "content-type": "application/octet-stream",
            "content-range": "bytes 1000-1006/1405788224",
            "content-length": "7",
          },
        });
      },
    );
    expect(seenUrl).toBe(nmtUpstreamUrl("onnx/model_q4.onnx_data"));
    expect(seenRange).toBe("bytes=1000-");
    expect(res?.status).toBe(206);
    expect(res?.headers.get("content-range")).toBe(
      "bytes 1000-1006/1405788224",
    );
    expect(await res?.text()).toBe("partial");
  });

  test("upstream failure is a detailed 502, not an opaque error", async () => {
    const res = await handleNmtModelProxy(
      req("/api/nmt-model/config.json"),
      async () => new Response("nope", { status: 503 }),
    );
    expect(res?.status).toBe(502);
    const body = (await res?.json()) as { error: string; upstream: string };
    expect(body.error).toContain("HTTP 503");
    expect(body.error).toContain("config.json");
    expect(body.upstream).toContain("huggingface.co");
  });

  test("upstream network failure names the file and cause", async () => {
    const res = await handleNmtModelProxy(
      req("/api/nmt-model/tokenizer.json"),
      async () => {
        throw new Error("connection reset");
      },
    );
    expect(res?.status).toBe(502);
    const body = (await res?.json()) as { error: string };
    expect(body.error).toContain("tokenizer.json");
    expect(body.error).toContain("connection reset");
  });
});

describe("content security policy", () => {
  test("connect-src allows Hugging Face and its redirect CDNs", () => {
    const connect = CONTENT_SECURITY_POLICY.split(";")
      .map((d) => d.trim())
      .find((d) => d.startsWith("connect-src"));
    expect(connect).toContain("'self'");
    for (const host of [
      "https://huggingface.co",
      "https://cdn-lfs.huggingface.co",
      "https://us.aws.cdn.hf.co",
      "https://cas-bridge.xethub.hf.co",
    ])
      expect(connect).toContain(host);
  });

  test("script-src/frame-src allow the YouTube playlist player", () => {
    /* Lam, 2027-01-02: frame-src allowed youtube-nocookie but
       script-src lacked www.youtube.com, so iframe_api (and the
       www-widgetapi.js it injects, same host) was CSP-blocked
       and the playlist showed "player could not load". */
    const directive = (name: string) =>
      CONTENT_SECURITY_POLICY.split(";")
        .map((d) => d.trim())
        .find((d) => d.startsWith(name));
    expect(directive("script-src")).toContain("https://www.youtube.com");
    expect(directive("frame-src")).toContain(
      "https://www.youtube-nocookie.com");
    expect(directive("frame-src")).toContain("https://www.youtube.com");
  });

  test("_headers carries the identical CSP", () => {
    const headers = readFileSync(
      join(root, "cloudflare/public/_headers"),
      "utf8",
    );
    expect(headers).toContain(`Content-Security-Policy: ${CONTENT_SECURITY_POLICY}`);
  });

  test("withSecurityHeaders adds CSP without touching the body", async () => {
    const res = withSecurityHeaders(
      new Response("<html></html>", {
        headers: { "content-type": "text/html" },
      }),
    );
    expect(res.headers.get("content-security-policy")).toBe(
      CONTENT_SECURITY_POLICY,
    );
    expect(await res.text()).toBe("<html></html>");
  });
});
