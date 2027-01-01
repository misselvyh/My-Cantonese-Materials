/* NMT routing diagnostics (Lam, 2027-01-01): exact skip-reason
 * classification, on-device trace ring buffer, diagnostic
 * report shape, and the 5 excerpt lines. Nothing here claims
 * an [NMT] result: fallback lines keep their real path.
 * Run: bun test client/src/nmt-diagnostics.test.ts */
import { describe, expect, test } from "bun:test";
import {
  NMT_EXCERPT_LINES,
  beginNmtDiagnosticRun,
  buildNmtDiagnosticReport,
  classifyNmtSkipReason,
  clearNmtTrace,
  finishNmtDiagnosticRun,
  loadNmtDiagnosticRun,
  loadNmtTrace,
  nmtDiagnosticNeedsRun,
  recordNmtTrace,
  summarizeNmtDiagnosticRun,
  type NmtDiagnosticState,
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

const line = (path: string, extra: Partial<NmtTraceLine> = {}): NmtTraceLine => ({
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
  ...extra,
});

const installedState = (
  downloadedAt: string | null = "2027-01-01T22:50:00.000Z",
): NmtDiagnosticState => ({
  runtimeEnabled: true,
  runtimeEnabledMirror: true,
  timeoutMs: 15000,
  confidenceThreshold: -1.5,
  model: {
    state: "installed",
    downloadedBytes: 1414912441,
    downloadedAt,
    missingFiles: [],
    error: "",
  },
  tokenizer: { state: "installed", missingFiles: [], error: "" },
  webgpu: { available: true, adapter: true, device: "webgpu", error: "" },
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
    /* No explicit run metadata: the lone history line is NOT
       presented as a current result. */
    expect(report.currentRun.ran).toBe(false);
    expect(report.currentRun.status).toBe("not_run");
    expect(report.trace).toEqual([]);
    expect(report.historyTrace).toHaveLength(1);
    expect(report.historyTrace[0]?.timeout_ms).toBe(60000);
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

describe("current run vs history (Lam, 2027-01-02 export)", () => {
  test("installed model + only pre-install history = no current run", () => {
    /* Her export: state installed, 200 trace lines all from
       before installation, all model_not_installed, zero NMT. */
    const history = Array.from({ length: 200 }, (_, i) =>
      line(i % 3 ? "IMPROVED_RULES" : "LOW_CONFIDENCE", {
        at: "2027-01-01T22:35:36.000Z",
        nmt_skip_reason: "model_not_installed",
        nmt_error: "model_not_installed: missing from cache: config.json",
      }),
    );
    const report = buildNmtDiagnosticReport(installedState(null), history, null);
    expect(report.questions.modelInstalled).toBe(true);
    expect(report.currentRun.ran).toBe(false);
    expect(report.currentRun.status).toBe("not_run");
    expect(report.currentRun.criterion.met).toBeNull();
    expect(report.currentRun.note).toContain("No diagnostic run");
    expect(report.trace).toEqual([]);
    expect(report.historyTrace).toHaveLength(200);
    expect(nmtDiagnosticNeedsRun(installedState(null), history, null)).toBe(true);
  });

  test("a replayed run is separated, timestamped and scored 4/5", () => {
    const storage = fakeStorage();
    const meta = beginNmtDiagnosticRun(
      "button", storage, new Date("2027-01-02T00:10:00.000Z"));
    const paths = ["NMT", "NMT", "TRANSLATION_MEMORY", "NMT", "IMPROVED_RULES"];
    const runLines = paths.map((path, i) =>
      line(path, {
        at: `2027-01-02T00:10:0${i}.000Z`,
        run_id: meta.runId,
        run_started_at: meta.startedAt,
        source: NMT_EXCERPT_LINES[i]?.source,
      }));
    const history = [line("IMPROVED_RULES", {
      at: "2027-01-01T22:35:36.000Z",
      nmt_skip_reason: "model_not_installed",
    })];
    finishNmtDiagnosticRun(meta, 5, "", storage,
      new Date("2027-01-02T00:11:00.000Z"));
    const loaded = loadNmtDiagnosticRun(storage);
    const report = buildNmtDiagnosticReport(
      installedState(), [...history, ...runLines], loaded);
    expect(report.currentRun.ran).toBe(true);
    expect(report.currentRun.isCurrent).toBe(true);
    expect(report.currentRun.startedAt).toBe("2027-01-02T00:10:00.000Z");
    expect(report.currentRun.completedLines).toBe(5);
    expect(report.currentRun.passCount).toBe(4);
    expect(report.currentRun.criterion).toEqual(
      { required: 4, total: 5, met: true });
    expect(report.trace).toHaveLength(5);
    expect(report.trace.every((l) => l.run_id === meta.runId)).toBe(true);
    expect(report.historyTrace).toHaveLength(1);
    expect(nmtDiagnosticNeedsRun(
      installedState(), [...history, ...runLines], loaded)).toBe(false);
  });

  test("a run predating the installation is stale, never current", () => {
    const storage = fakeStorage();
    const meta = beginNmtDiagnosticRun(
      "button", storage, new Date("2027-01-01T22:35:00.000Z"));
    const runLines = NMT_EXCERPT_LINES.map((l) =>
      line("IMPROVED_RULES", {
        run_id: meta.runId, run_started_at: meta.startedAt,
        source: l.source, nmt_skip_reason: "model_not_installed",
      }));
    finishNmtDiagnosticRun(meta, 5, "", storage,
      new Date("2027-01-01T22:36:00.000Z"));
    const { currentRun, historyTrace } = summarizeNmtDiagnosticRun(
      installedState("2027-01-01T23:03:00.000Z"), runLines,
      loadNmtDiagnosticRun(storage));
    expect(currentRun.ran).toBe(false);
    expect(currentRun.status).toBe("stale");
    expect(currentRun.note).toContain("predates the current model installation");
    expect(currentRun.lines).toEqual([]);
    expect(historyTrace).toHaveLength(5);
  });

  test("incomplete/failed run: criterion undecided, lines kept apart", () => {
    const storage = fakeStorage();
    const meta = beginNmtDiagnosticRun(
      "download", storage, new Date("2027-01-02T00:20:00.000Z"));
    const runLines = [line("NMT", { run_id: meta.runId })];
    finishNmtDiagnosticRun(meta, 1, "worker died", storage,
      new Date("2027-01-02T00:21:00.000Z"));
    const report = buildNmtDiagnosticReport(
      installedState(), runLines, loadNmtDiagnosticRun(storage));
    expect(report.currentRun.status).toBe("failed");
    expect(report.currentRun.completedLines).toBe(1);
    expect(report.currentRun.criterion.met).toBeNull();
    expect(report.currentRun.note).toContain("worker died");
    expect(nmtDiagnosticNeedsRun(
      installedState(), runLines, loadNmtDiagnosticRun(storage))).toBe(true);
  });

  test("clearing the trace also clears the run metadata", () => {
    const storage = fakeStorage();
    beginNmtDiagnosticRun("button", storage);
    recordNmtTrace(line("NMT"), storage);
    clearNmtTrace(storage);
    expect(loadNmtTrace(storage)).toEqual([]);
    expect(loadNmtDiagnosticRun(storage)).toBeNull();
  });
});
