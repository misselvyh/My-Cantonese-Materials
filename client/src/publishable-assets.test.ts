/* Publishable-size guard (Lam, 2026-12-31): syncing the shared
 * link failed with "web artifact has a publishable file that is
 * too large: asset_limit_bytes=26214400
 * asset_actual_bytes=29520971" — the 29.5 MB ONNX Runtime JSEP
 * .wasm. It now ships split into three <10 MB parts reassembled
 * at inference time (nmt.ts), and no .onnx model weights are
 * bundled (HY-MT1.5 downloads on click only).
 *
 * Run after a build: bun test client/src/publishable-assets.test.ts
 * Fails if any built file exceeds 25 MiB or any .onnx ships. */
import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const LIMIT_BYTES = 26_214_400; // 25 MiB publishable-file limit
const ROOT = join(import.meta.dir, "..", "..");
const DIST = join(ROOT, "client", "dist");
const PARTS = [0, 1, 2].map((i) =>
  join(ROOT, "client", "src", "assets", "nmt", `ort-wasm-jsep-${i}.bin`),
);
// sha256 of onnxruntime-web 1.31.1
// dist/ort-wasm-simd-threaded.jsep.wasm (29,520,971 bytes).
const WASM_SHA256 =
  "5ab8361783822d02a57d1e97cf2514bceb451a628f2b29ae0d7b6e618201ff8f";
const WASM_BYTES = 29_520_971;

function walk(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    return entry.isDirectory() ? walk(path) : [path];
  });
}

describe("publishable assets stay under the 25 MiB limit", () => {
  test("split wasm parts are each under the limit and reassemble byte-identically", () => {
    const hash = createHash("sha256");
    let total = 0;
    for (const part of PARTS) {
      const bytes = readFileSync(part);
      expect(bytes.byteLength).toBeLessThan(LIMIT_BYTES);
      total += bytes.byteLength;
      hash.update(bytes);
    }
    expect(total).toBe(WASM_BYTES);
    expect(hash.digest("hex")).toBe(WASM_SHA256);
  });

  test("no built file exceeds 25 MiB and no .onnx model is bundled", () => {
    if (!existsSync(DIST)) {
      throw new Error("client/dist missing — build first, then run this test");
    }
    const files = walk(DIST);
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      expect(file.endsWith(".onnx")).toBe(false);
      expect(file.endsWith(".onnx_data")).toBe(false);
      expect(statSync(file).size).toBeLessThanOrEqual(LIMIT_BYTES);
    }
  });
});
