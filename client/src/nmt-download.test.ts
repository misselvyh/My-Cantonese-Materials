/* HY-MT click-download guard (Lam, 2027-01-01): on the
 * deployed Cloudflare copy the download died with a bare
 * "Failed to fetch" and config.json, generation_config.json,
 * onnx/model_q4.onnx, onnx/model_q4.onnx_data, tokenizer.json
 * and tokenizer_config.json all stayed missing from the cache.
 * These tests pin the fix: same-origin Worker proxy first,
 * direct Hugging Face fallback, per-file retry resuming by
 * Range, and errors that name the file, URL and HTTP status /
 * error type. Run: bun test client/src/nmt-download.test.ts */
import { describe, expect, test } from "bun:test";
import { fetchModelFile, nmtProxyUrl, NMT_MODEL_REPO } from "./nmt";

const ORIGIN = "https://my-cantonese-materials.edu-lang.workers.dev";
const noSleep = async () => {};
const bytes = (s: string) => new TextEncoder().encode(s);

function streamResponse(
  chunks: string[],
  init: ResponseInit = {},
): Response {
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      for (const chunk of chunks) controller.enqueue(bytes(chunk));
      controller.close();
    },
  });
  return new Response(body, init);
}

describe("fetchModelFile", () => {
  test("proxy URL is same-origin /api/nmt-model/<file>", () => {
    expect(nmtProxyUrl("onnx/model_q4.onnx_data", ORIGIN)).toBe(
      `${ORIGIN}/api/nmt-model/onnx/model_q4.onnx_data`,
    );
  });

  test("downloads through the same-origin proxy first", async () => {
    const urls: string[] = [];
    const seen: number[] = [];
    const blob = await fetchModelFile(
      NMT_MODEL_REPO,
      "config.json",
      (n) => seen.push(n),
      {
        origin: ORIGIN,
        sleep: noSleep,
        fetchFn: async (url) => {
          urls.push(url);
          return streamResponse(["{\"a\":", "1}"], {
            headers: { "content-length": "7" },
          });
        },
      },
    );
    expect(urls).toEqual([`${ORIGIN}/api/nmt-model/config.json`]);
    expect(await blob.text()).toBe("{\"a\":1}");
    expect(seen[seen.length - 1]).toBe(7);
  });

  test("falls back to direct Hugging Face when no proxy route", async () => {
    const urls: string[] = [];
    const blob = await fetchModelFile(
      NMT_MODEL_REPO,
      "tokenizer.json",
      () => {},
      {
        origin: ORIGIN,
        sleep: noSleep,
        fetchFn: async (url) => {
          urls.push(url);
          if (url.startsWith(ORIGIN))
            return new Response("<html>not found</html>", {
              status: 404,
              headers: { "content-type": "text/html" },
            });
          return streamResponse(["tok"]);
        },
      },
    );
    expect(urls[1]).toBe(
      "https://huggingface.co/onnx-community/HY-MT1.5-1.8B-ONNX/resolve/main/tokenizer.json",
    );
    expect(await blob.text()).toBe("tok");
  });

  test("retries a dropped connection resuming by Range", async () => {
    const ranges: (string | undefined)[] = [];
    let call = 0;
    const blob = await fetchModelFile(
      NMT_MODEL_REPO,
      "onnx/model_q4.onnx",
      () => {},
      {
        origin: ORIGIN,
        sleep: noSleep,
        fetchFn: async (_url, init) => {
          call++;
          ranges.push(
            (init?.headers as Record<string, string> | undefined)?.range,
          );
          if (call === 1) {
            // First attempt: 4 bytes then the connection drops.
            const body = new ReadableStream<Uint8Array>({
              start(controller) {
                controller.enqueue(bytes("abcd"));
                // Drop after the chunk is delivered, like a real
                // network cut mid-download.
                setTimeout(
                  () => controller.error(new TypeError("Failed to fetch")),
                  5,
                );
              },
            });
            return new Response(body, {
              headers: { "content-length": "8" },
            });
          }
          return streamResponse(["efgh"], {
            status: 206,
            headers: { "content-range": "bytes 4-7/8" },
          });
        },
      },
    );
    expect(ranges[1]).toBe("bytes=4-");
    expect(await blob.text()).toBe("abcdefgh");
  });

  test("failure names file, both URLs, status and error type", async () => {
    const error = await fetchModelFile(
      NMT_MODEL_REPO,
      "config.json",
      () => {},
      {
        origin: ORIGIN,
        sleep: noSleep,
        maxAttempts: 2,
        fetchFn: async (url) => {
          if (url.startsWith(ORIGIN))
            return new Response(
              JSON.stringify({ error: "Upstream HTTP 503 for config.json" }),
              { status: 502, headers: { "content-type": "application/json" } },
            );
          throw new TypeError("Failed to fetch");
        },
      },
    ).catch((e: Error) => e);
    expect(error).toBeInstanceOf(Error);
    const message = (error as Error).message;
    expect(message).toContain("config.json");
    expect(message).toContain("/api/nmt-model/config.json");
    expect(message).toContain("HTTP 502");
    expect(message).toContain("Upstream HTTP 503");
    expect(message).toContain("huggingface.co");
    expect(message).toContain("TypeError: Failed to fetch");
    expect(message).toContain("attempt 2/2");
  });
});
