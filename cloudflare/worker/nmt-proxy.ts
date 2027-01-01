/* Same-origin proxy for the HY-MT1.5 model download (Lam,
 * 2027-01-01: on the deployed Cloudflare copy the Admin →
 * Packages download died with a bare "Failed to fetch" and all
 * six model files stayed missing from the cache).
 *
 * Diagnosis (verified 2027-01-01): the six Hugging Face URLs
 * exist, answer with CORS headers for the deployed origin, and
 * the Worker served no CSP and no service worker — yet the
 * browser-side cross-origin fetch still failed on the device
 * (redirect chain huggingface.co -> resolve-cache / Xet CDN
 * us.aws.cdn.hf.co, mobile network filtering, or an iframe CSP
 * on other surfaces can all produce that opaque TypeError).
 * The robust fix is to not depend on the browser reaching
 * Hugging Face at all: the client downloads each file from
 * this Worker (same origin, GET /api/nmt-model/<file>), and
 * the Worker streams it from Hugging Face server-side,
 * forwarding Range so an interrupted 1.4 GB download resumes
 * instead of restarting. The client still falls back to the
 * direct Hugging Face URL when this route is absent (e.g.
 * inside Muse), and stores the bytes in the Cache API under
 * the canonical Hugging Face URL either way, so inference is
 * unchanged.
 *
 * Only the six known model files are proxied — this is not an
 * open proxy. */

export const NMT_MODEL_REPO = "onnx-community/HY-MT1.5-1.8B-ONNX";

export const NMT_MODEL_FILES = [
  "config.json",
  "generation_config.json",
  "tokenizer_config.json",
  "tokenizer.json",
  "onnx/model_q4.onnx",
  "onnx/model_q4.onnx_data",
] as const;

export function nmtUpstreamUrl(file: string): string {
  return `https://huggingface.co/${NMT_MODEL_REPO}/resolve/main/${file}`;
}

/* Content-Security-Policy served with the app on Cloudflare.
 * connect-src explicitly allows the model download hosts
 * (direct Hugging Face fallback + its redirect CDNs) so a CSP
 * can never be the reason the download fails; everything else
 * the app really uses is listed too: Google Fonts, the YouTube
 * IFrame API script (www.youtube.com/iframe_api, which injects
 * www-widgetapi.js from the same host — without it in
 * script-src the playlist player could never load, Lam
 * 2027-01-02), YouTube embeds/thumbnails, Google Drive lesson
 * audio, blob: workers
 * and WASM for the ONNX runtime. The identical policy is in
 * cloudflare/public/_headers for static-asset responses; a
 * test pins the two copies together. */
export const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob: https://www.youtube.com",
  "worker-src 'self' blob:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https:",
  "media-src 'self' data: blob: https:",
  "frame-src https://www.youtube-nocookie.com https://www.youtube.com https://drive.google.com",
  "connect-src 'self' blob: data:" +
    " https://huggingface.co https://*.huggingface.co" +
    " https://cdn-lfs.huggingface.co" +
    " https://*.hf.co https://*.cdn.hf.co https://us.aws.cdn.hf.co" +
    " https://cas-bridge.xethub.hf.co" +
    " https://fonts.googleapis.com https://fonts.gstatic.com" +
    " https://www.youtube-nocookie.com https://i.ytimg.com",
  "manifest-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join("; ");

/** Add the CSP (and friends) to an HTML/asset response without
 *  disturbing its status, body or other headers. */
export function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("content-security-policy", CONTENT_SECURITY_POLICY);
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

/** Handle GET/HEAD /api/nmt-model/<file>. Returns null when the
 *  path is not a model-download path (caller continues routing);
 *  a JSON error response for unknown files or upstream failures,
 *  so the client can show the exact status instead of an opaque
 *  "Failed to fetch". */
export async function handleNmtModelProxy(
  request: Request,
  fetchFn: FetchFn = (url, init) => fetch(url, init),
): Promise<Response | null> {
  const url = new URL(request.url);
  const prefix = "/api/nmt-model/";
  if (!url.pathname.startsWith(prefix)) return null;
  const file = decodeURIComponent(url.pathname.slice(prefix.length));
  const json = (body: unknown, status: number) =>
    new Response(JSON.stringify(body), {
      status,
      headers: { "content-type": "application/json; charset=utf-8" },
    });
  if (request.method !== "GET" && request.method !== "HEAD")
    return json({ error: "Method not allowed." }, 405);
  if (!(NMT_MODEL_FILES as readonly string[]).includes(file))
    return json({ error: `Unknown model file: ${file}` }, 404);

  const upstream = nmtUpstreamUrl(file);
  const headers: Record<string, string> = {};
  const range = request.headers.get("range");
  if (range) headers.range = range;
  let res: Response;
  try {
    res = await fetchFn(upstream, {
      method: request.method,
      headers,
      redirect: "follow",
    });
  } catch (error) {
    return json(
      {
        error: `Upstream fetch failed for ${file}: ${
          error instanceof Error ? error.message : String(error)
        }`,
        upstream,
      },
      502,
    );
  }
  if (!res.ok && res.status !== 206) {
    return json(
      { error: `Upstream HTTP ${res.status} for ${file}`, upstream },
      502,
    );
  }
  const out = new Headers();
  for (const name of [
    "content-type",
    "content-length",
    "content-range",
    "accept-ranges",
    "etag",
  ]) {
    const value = res.headers.get(name);
    if (value) out.set(name, value);
  }
  if (!out.has("content-type"))
    out.set("content-type", "application/octet-stream");
  out.set("cache-control", "no-store");
  out.set("x-nmt-source", upstream);
  return new Response(request.method === "HEAD" ? null : res.body, {
    status: res.status,
    headers: out,
  });
}
