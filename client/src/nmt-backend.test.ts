/* ONNX Runtime Web backend coherence (Lam, 2027-01-02).
 *
 * Her light diagnostic completed 5/5 lines with passCount 0:
 * every line failed with "load_failed: ONNX session failed
 * (webgpu: no available backend found. ERR: [webgpu]
 * TypeError: $(...).webgpuInit is not a function)" although
 * the model (1,414,912,441 bytes), the tokenizer and a WebGPU
 * adapter were all present. Root cause: onnxruntime-web
 * 1.31.1's WebGPU bundle embeds the ASYNCIFY wasm factory and
 * expects ort-wasm-simd-threaded.asyncify.wasm, but the app
 * shipped the JSEP .wasm/.mjs and forced them through
 * wasmPaths — the JSEP factory defines no webgpuInit.
 *
 * This test pins the shipped bundle/assets pair and actually
 * instantiates the asyncify factory with the shipped wasm
 * bytes, asserting webgpuInit exists. Creating a real WebGPU
 * session still needs a browser GPU (Lam's S23 after deploy);
 * nothing here claims an [NMT] result.
 * Run: bun test client/src/nmt-backend.test.ts */
import { describe, expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const DIST = join(ROOT, "node_modules", "onnxruntime-web", "dist");
const ASSETS = join(ROOT, "client", "src", "assets", "nmt");

const ASYNCIFY_WASM_SHA256 =
  "ca319e9539cd0f1e291cf56074760121eaf39650f5dbf84b6e52c07f4b2944ec";
const ASYNCIFY_WASM_BYTES = 28_747_738;

function shippedWasm(): Buffer {
  return Buffer.concat(
    [0, 1, 2].map((i) =>
      readFileSync(join(ASSETS, `ort-wasm-asyncify-${i}.bin`))),
  );
}

describe("onnxruntime-web 1.31.1 WebGPU backend assets", () => {
  test("package version is the one the assets were taken from", () => {
    const pkg = JSON.parse(
      readFileSync(join(ROOT, "node_modules", "onnxruntime-web", "package.json"), "utf8"),
    );
    expect(pkg.version).toBe("1.31.1");
  });

  test("shipped wasm parts reassemble to the asyncify binary, byte-identical", () => {
    const wasm = shippedWasm();
    expect(wasm.byteLength).toBe(ASYNCIFY_WASM_BYTES);
    expect(createHash("sha256").update(wasm).digest("hex"))
      .toBe(ASYNCIFY_WASM_SHA256);
    // And identical to the installed package's asyncify wasm.
    const installed = readFileSync(
      join(DIST, "ort-wasm-simd-threaded.asyncify.wasm"));
    expect(wasm.equals(installed)).toBe(true);
  });

  test("no JSEP assets remain in the shipped set", () => {
    for (let i = 0; i < 3; i++) {
      expect(existsSync(join(ASSETS, `ort-wasm-jsep-${i}.bin`))).toBe(false);
    }
  });

  test("the WebGPU bundle expects asyncify and defines webgpuInit", () => {
    const bundle = readFileSync(
      join(DIST, "ort.webgpu.bundle.min.mjs"), "utf8");
    expect(bundle).toContain("ort-wasm-simd-threaded.asyncify.wasm");
    expect(bundle).toContain("ort-wasm-simd-threaded.asyncify.mjs");
    expect(bundle).not.toContain("ort-wasm-simd-threaded.jsep.wasm");
    // Embedded factory assignment, not just the call site.
    expect(bundle).toMatch(/\.webgpuInit=/);
    expect(bundle).toContain(".webgpuInit(");
  });

  test("the JSEP factory really has no webgpuInit (the old failure)", () => {
    const jsep = readFileSync(
      join(DIST, "ort-wasm-simd-threaded.jsep.mjs"), "utf8");
    expect(jsep).not.toContain("webgpuInit");
    const asyncify = readFileSync(
      join(DIST, "ort-wasm-simd-threaded.asyncify.mjs"), "utf8");
    expect(asyncify).toContain("webgpuInit");
  });

  test("asyncify factory + shipped wasm instantiate with webgpuInit", async () => {
    const factory = (
      await import(
        join(DIST, "ort-wasm-simd-threaded.asyncify.mjs"))
    ).default;
    const mod = await factory({
      wasmBinary: shippedWasm(),
      numThreads: 1,
    });
    expect(typeof mod.webgpuInit).toBe("function");
  }, 30_000);

  test("app wiring: bundle imported, wasm-only override, no mjs override", () => {
    const nmt = readFileSync(join(ROOT, "client", "src", "nmt.ts"), "utf8");
    const worker = readFileSync(
      join(ROOT, "client", "src", "nmt-worker.js"), "utf8");
    expect(nmt).toContain("ort.webgpu.bundle.min.mjs");
    expect(nmt).toContain("ort-wasm-asyncify-0.bin");
    expect(nmt).not.toContain("jsep");
    expect(nmt).not.toContain("mjsUrl");
    expect(worker).toContain(
      "ort.env.wasm.wasmPaths = { wasm: msg.wasmUrl }");
    expect(worker).not.toContain("msg.mjsUrl");
  });
});

/* Lam, 2027-01-02: stale bundle after deploy. No service
 * worker; HTML revalidates, hashed assets immutable, build
 * version visible in Admin and sent as X-App-Build. */
describe("cache policy + build version", () => {
  test("client and Cloudflare worker carry the same build version", async () => {
    const { APP_BUILD_VERSION } = await import("./build-version");
    const workerIndex = readFileSync(
      join(ROOT, "cloudflare", "worker", "index.ts"), "utf8");
    expect(workerIndex).toContain(
      `APP_BUILD_VERSION = "${APP_BUILD_VERSION}"`);
    expect(workerIndex).toContain('"x-app-build"');
    expect(workerIndex).toContain("no-cache, must-revalidate");
    expect(workerIndex).toContain(
      "public, max-age=31536000, immutable");
  });

  test("_headers: HTML no-cache, assets immutable, no service worker", () => {
    const headers = readFileSync(
      join(ROOT, "cloudflare", "public", "_headers"), "utf8");
    expect(headers).toContain("/index.html\n  Cache-Control: no-cache");
    expect(headers).toContain(
      "/assets/*\n  Cache-Control: public, max-age=31536000, immutable");
    const legacy = readFileSync(
      join(ROOT, "client", "src", "legacy.ts"), "utf8");
    expect(legacy).not.toContain("serviceWorker");
  });
});
