/* NMT routing diagnostics (Lam, 2027-01-01): exact skip-reason
 * classification, on-device trace ring buffer, diagnostic
 * report shape, and the 5 excerpt lines. Nothing here claims
 * an [NMT] result: fallback lines keep their real path.
 * Run: bun test client/src/nmt-diagnostics.test.ts */
import { describe, expect, test } from "bun:test";
import {
  NMT_EXCERPT_LINES,
  buildNmtDiagnosticReport,
  classifyNmtSkipReason,
  clearNmtTrace,
  loadNmtTrace,
  recordNmtTrace,
  type NmtTraceLine,
} from "./nmt-diagnostics";
import { nmtTimeouts } from "./nmt";
import { normalizeModuleSettings } from "./offline-modules";

function fakeStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const line = (path: string): NmtTraceLine => ({
  at: "2027-01-01T12:00:00.000Z",
  source: "銀幕上那對伴侶 幾經給愛情愚弄",
  target: "en",
  path,
  model: path === "NMT" ? "onnx-community/HY-MT1.5-1.8B-ONNX (q4)" : null,
  confidence: path === "NMT" ? -0.31 : 0.62,
  elapsed_ms: 1234,
  timeout_ms: 60000,
  first_token_deadline_ms: 2000,
  load_ms: 0,
  device: "webgpu",
  nmt_skip_reason: path === "NMT" ? "" : "timeout_first_token",
  nmt_error: path === "NMT" ? "" : "timeout_first_token_2000ms",
  translation: "On the screen…",
});

describe("excerpt lines", () => {
  test("the 5 lines Lam quoted, EN", () => {
    expect(NMT_EXCERPT_LINES.map((l) => l.source)).toEqual([
      "銀幕上那對伴侶 幾經給愛情愚弄",
      "橋段俗套我都竟有眼淚暗湧 幼嫩如小童",
      "成熟像我已是觀眾 替那一雙主角無緣而肉痛",
      "告別再重逢 只有後悔沒有作用",
      "何時 熱血的初戀已凍 活躍的花火也凍",
    ]);
    expect(NMT_EXCERPT_LINES.every((l) => l.target === "en")).toBe(true);
  });
});

describe("exact skip reasons", () => {
  test("classifies every routing outcome", () => {
    expect(classifyNmtSkipReason("")).toBe("");
    expect(classifyNmtSkipReason("not_installed")).toBe("model_not_installed");
    expect(
      classifyNmtSkipReason(
        "model_not_installed: missing from cache: onnx/model_q4.onnx_data",
      ),
    ).toBe("model_not_installed");
    expect(
      classifyNmtSkipReason(
        "tokenizer_not_installed: missing from cache: tokenizer.json",
      ),
    ).toBe("tokenizer_not_installed");
    expect(classifyNmtSkipReason("timeout_load_180000ms")).toBe("timeout_load");
    expect(classifyNmtSkipReason("timeout_first_token_2000ms")).toBe(
      "timeout_first_token",
    );
    expect(classifyNmtSkipReason("timeout_total_60000ms")).toBe(
      "timeout_total",
    );
    expect(classifyNmtSkipReason("load_failed: ONNX session failed (…)")).toBe(
      "exception",
    );
    expect(classifyNmtSkipReason("worker_error: boom")).toBe("exception");
  });
});

describe("deadline policy", () => {
  test("load is separate; WebGPU first token 2 s, total 60 s", () => {
    const t = nmtTimeouts(10000, true);
    expect(t.loadMs).toBe(180000);
    expect(t.firstTokenMs).toBe(2000);
    expect(t.totalMs).toBe(60000);
  });
  test("WASM first token keeps the admin timeout", () => {
    expect(nmtTimeouts(10000, false).firstTokenMs).toBe(10000);
    expect(nmtTimeouts(20000, false).totalMs).toBe(60000);
  });
});

describe("trace ring buffer", () => {
  test("records, reloads (page reload), clears; fallback stays honest", () => {
    const storage = fakeStorage();
    recordNmtTrace(line("IMPROVED_RULES"), storage);
    recordNmtTrace(line("NMT"), storage);
    const reloaded = loadNmtTrace(storage);
    expect(reloaded).toHaveLength(2);
    expect(reloaded[0]?.path).toBe("IMPROVED_RULES");
    expect(reloaded[0]?.nmt_skip_reason).toBe("timeout_first_token");
    expect(reloaded[1]?.path).toBe("NMT");
    clearNmtTrace(storage);
    expect(loadNmtTrace(storage)).toEqual([]);
  });
});

describe("diagnostic report", () => {
  test("five questions answered from device state", () => {
    const report = buildNmtDiagnosticReport(
      {
        runtimeEnabled: true,
        runtimeEnabledMirror: true,
        timeoutMs: 10000,
        confidenceThreshold: -1.2,
        model: {
          state: "installed",
          downloadedBytes: 1415000000,
          downloadedAt: "2027-01-01T10:00:00.000Z",
          missingFiles: [],
          error: "",
        },
        tokenizer: { state: "installed", missingFiles: [], error: "" },
        webgpu: { available: true, adapter: true, device: "webgpu", error: "" },
      },
      [line("NMT")],
    );
    expect(report.questions).toEqual({
      runtimeToggleEnabled: true,
      runtimeToggleMirror: true,
      modelInstalled: true,
      tokenizerInstalled: true,
      webgpuAvailable: true,
      webgpuAdapter: true,
    });
    expect(report.trace[0]?.timeout_ms).toBe(60000);
  });
});

describe("toggle persistence", () => {
  test("enabled NMT toggle survives a settings round-trip (reload)", () => {
    const saved = JSON.parse(
      JSON.stringify({
        nmt: { enabled: true, timeoutMs: 10000, confidenceThreshold: -1.2, yueZhRepo: "" },
      }),
    );
    const reloaded = normalizeModuleSettings(saved);
    expect(reloaded.nmt.enabled).toBe(true);
    expect(reloaded.nmt.confidenceThreshold).toBe(-1.2);
  });
});
