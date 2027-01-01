/* Forced admin NMT validation tests (Lam, 2026-12-31):
 * Transformers.js >= 4.2.0 gate (hunyuan_v1_dense), WebGPU
 * error handling, and the 4 validation phrases with honest
 * traces. Run: bun test client/src/nmt-validation.test.ts */
import { describe, expect, test } from "bun:test";
import {
  NMT_VALIDATION_CASES,
  TRANSFORMERS_JS_INSTALLED_VERSION,
  TRANSFORMERS_JS_REQUIRED_VERSION,
  buildNmtValidationReport,
  evaluateValidationCase,
  nmtFallbackPath,
  probeWebGpu,
  transformersVersionSatisfies,
} from "./nmt-validation";
import { DEFAULT_MODULE_SETTINGS, translateLineOffline } from "./offline-modules";

describe("Transformers.js version gate (>= 4.2.0 for hunyuan_v1_dense)", () => {
  test("required version is 4.2.0", () => {
    expect(TRANSFORMERS_JS_REQUIRED_VERSION).toBe("4.2.0");
  });
  test("versions below 4.2.0 fail the gate", () => {
    expect(transformersVersionSatisfies("4.1.9")).toBe(false);
    expect(transformersVersionSatisfies("3.8.1")).toBe(false);
    expect(transformersVersionSatisfies(null)).toBe(false);
    expect(transformersVersionSatisfies(undefined)).toBe(false);
  });
  test("4.2.0 and later pass the gate", () => {
    expect(transformersVersionSatisfies("4.2.0")).toBe(true);
    expect(transformersVersionSatisfies("4.10.0")).toBe(true);
    expect(transformersVersionSatisfies("^4.2.0")).toBe(true);
  });
  test("honest state: transformers is not installed in this artifact", () => {
    // Adding ^4.2.0 / 4.2.0 / latest fails on detect-libc /
    // @huggingface/tokenizers conflicts in the reviewed
    // package tree (2026-12-31), so the gate is NOT met via
    // Transformers.js and the report must say so; the model
    // runs on onnxruntime-web directly instead.
    expect(TRANSFORMERS_JS_INSTALLED_VERSION).toBeNull();
    expect(transformersVersionSatisfies(TRANSFORMERS_JS_INSTALLED_VERSION)).toBe(false);
  });
});

describe("WebGPU error handling", () => {
  test("no navigator.gpu -> WASM with a clear error, no crash", async () => {
    const probe = await probeWebGpu({});
    expect(probe.available).toBe(false);
    expect(probe.device).toBe("wasm");
    expect(probe.error).toContain("WebGPU not available");
    const probe2 = await probeWebGpu(undefined);
    expect(probe2.device).toBe("wasm");
  });
  test("no GPU adapter -> WASM", async () => {
    const probe = await probeWebGpu({ gpu: { requestAdapter: async () => null } });
    expect(probe.available).toBe(true);
    expect(probe.adapter).toBe(false);
    expect(probe.device).toBe("wasm");
    expect(probe.error).toContain("no GPU adapter");
  });
  test("adapter request throws -> WASM, error kept", async () => {
    const probe = await probeWebGpu({
      gpu: { requestAdapter: async () => { throw new Error("gpu blocked"); } },
    });
    expect(probe.device).toBe("wasm");
    expect(probe.error).toContain("gpu blocked");
  });
  test("adapter present -> WebGPU", async () => {
    const probe = await probeWebGpu({ gpu: { requestAdapter: async () => ({}) } });
    expect(probe.device).toBe("webgpu");
    expect(probe.error).toBe("");
  });
  test("worker init failure / timeout falls back to improved rules", () => {
    expect(nmtFallbackPath("worker_error: boom").path).toBe("IMPROVED_RULES");
    expect(nmtFallbackPath("timeout_10000ms").path).toBe("IMPROVED_RULES");
    expect(nmtFallbackPath("not_installed").reason).toBe("not_installed");
  });
  test("pipeline without WebGPU/NMT still translates (fallback, no crash)", () => {
    const res = translateLineOffline(
      "銀幕上那對伴侶", "en", {}, DEFAULT_MODULE_SETTINGS,
    );
    expect(res.path).not.toBe("NMT");
    expect(res.translation.length).toBeGreaterThan(0);
  });
});

describe("4 validation phrases", () => {
  test("3 forced NMT + 心扉 translation memory", () => {
    expect(NMT_VALIDATION_CASES.map((c) => [c.source, c.target, c.expectedPath])).toEqual([
      ["銀幕上那對伴侶", "en", "NMT"],
      ["橋段俗套我都竟有眼淚暗湧", "fr", "NMT"],
      ["替那一雙主角無緣而肉痛", "fr", "NMT"],
      ["心扉", "en", "TRANSLATION_MEMORY"],
    ]);
  });
  test("a real NMT result passes every check", () => {
    const res = evaluateValidationCase(NMT_VALIDATION_CASES[0]!, {
      translation: "That pair of lovers on the silver screen",
      path: "NMT",
      model: "onnx-community/HY-MT1.5-1.8B-ONNX (q4)",
      confidence: -0.42,
      elapsedMs: 3200,
      downloadedBytes: 1_415_000_000,
      device: "webgpu",
    });
    expect(res.passed).toBe(true);
  });
  test("fallback trace never passes as NMT (no fake proof)", () => {
    const res = evaluateValidationCase(NMT_VALIDATION_CASES[0]!, {
      translation: "The couple on the silver screen",
      path: "PHRASE_TABLE",
      model: null,
      confidence: 0.99,
      elapsedMs: 0,
      downloadedBytes: 0,
      nmtError: "not_installed",
    });
    expect(res.passed).toBe(false);
    expect(res.checks.expectedPath).toBe(false);
    expect(res.checks.downloadedBytesReal).toBe(false);
  });
  test("CJK residue and banned glosses fail", () => {
    const res = evaluateValidationCase(NMT_VALIDATION_CASES[2]!, {
      translation: "meat ache 肉痛",
      path: "NMT",
      model: "onnx-community/HY-MT1.5-1.8B-ONNX (q4)",
      confidence: -0.5,
      elapsedMs: 1000,
      downloadedBytes: 1_415_000_000,
    });
    expect(res.checks.noCjkResidue).toBe(false);
    expect(res.checks.noBannedGloss).toBe(false);
    expect(res.passed).toBe(false);
  });
  test("心扉 resolves from translation memory before NMT/rules", () => {
    const res = translateLineOffline("心扉", "en", {
      tm: (line: string) => line === "心扉"
        ? { translation: "the depths of my heart", note: "", segments: 1, kind: "vocab" }
        : null,
    } as never, DEFAULT_MODULE_SETTINGS);
    expect(res.path).toBe("TRANSLATION_MEMORY");
    const evaluated = evaluateValidationCase(NMT_VALIDATION_CASES[3]!, {
      translation: res.translation, path: res.path,
      confidence: res.confidence, elapsedMs: 0, downloadedBytes: 0,
    });
    expect(evaluated.passed).toBe(true);
  });
  test("report is not_run (honest) when the model is not downloaded", async () => {
    const webgpu = await probeWebGpu({});
    const cases = NMT_VALIDATION_CASES.map((c) =>
      evaluateValidationCase(c, {
        translation: "fallback", path: "IMPROVED_RULES",
        nmtError: "not_installed",
      }));
    const report = buildNmtValidationReport({
      webgpu, modelState: "not_installed",
      downloadedBytes: 0, downloadedAt: null, cases,
    });
    expect(report.status).toBe("not_run");
    expect(report.reason).toContain("not downloaded");
    expect(report.transformersJs.satisfies).toBe(false);
    expect(report.cases.every((c) => c.path !== "NMT")).toBe(true);
  });
});
