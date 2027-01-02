/* NMT routing diagnostics (Lam, 2027-01-01): exact skip-reason
 * classification, on-device trace ring buffer, diagnostic
 * report shape, and the 5 excerpt lines. Nothing here claims
 * an [NMT] result: fallback lines keep their real path.
 * Run: bun test client/src/nmt-diagnostics.test.ts */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  NMT_EXCERPT_LINES,
  NMT_DEFAULT_CONFIDENCE_THRESHOLD,
  beginNmtDiagnosticRun,
  buildNmtDiagnosticReport,
  classifyNmtSkipReason,
  isNmtBackendInitFailure,
  clearNmtTrace,
  finishNmtDiagnosticRun,
  loadNmtDiagnosticRun,
  loadNmtTrace,
  nmtDiagnosticNeedsRun,
  recordNmtTrace,
  summarizeNmtDiagnosticRun,
  updateNmtDiagnosticRunProgress,
  pauseNmtDiagnosticRun,
  detectInterruptedNmtDiagnosticRun,
  markNmtDiagnosticInterrupted,
  assessNmtDiagnosticRisk,
  beginNmtHeavyOp,
  loadNmtHeavyOp,
  clearNmtHeavyOp,
  detectInterruptedNmtHeavyOp,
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
      "backend_unavailable",
    );
    expect(classifyNmtSkipReason("worker_error: boom")).toBe(
      "backend_unavailable",
    );
  });

  test("backend init failure: Lam's exact 2027-01-02 error stops the run", () => {
    const exact =
      "load_failed: ONNX session failed (webgpu: no available backend found. " +
      "ERR: [webgpu] TypeError: $(...).webgpuInit is not a function)";
    expect(isNmtBackendInitFailure(exact)).toBe(true);
    expect(classifyNmtSkipReason(exact)).toBe("backend_unavailable");
    expect(isNmtBackendInitFailure("webgpu_required: no adapter")).toBe(true);
    expect(isNmtBackendInitFailure("wasm_load_failed: HTTP 404")).toBe(true);
    expect(isNmtBackendInitFailure("timeout_load_180000ms")).toBe(true);
    // Per-line outcomes never abort the run as a backend failure.
    expect(isNmtBackendInitFailure("timeout_first_token_2000ms")).toBe(false);
    expect(isNmtBackendInitFailure("timeout_total_60000ms")).toBe(false);
    expect(isNmtBackendInitFailure("not_installed")).toBe(false);
    expect(isNmtBackendInitFailure("")).toBe(false);
  });

  test("confidence threshold default -1.2; explicit saved value preserved", () => {
    expect(NMT_DEFAULT_CONFIDENCE_THRESHOLD).toBe(-1.2);
    expect(normalizeModuleSettings({}).nmt.confidenceThreshold).toBe(-1.2);
    expect(
      normalizeModuleSettings({ nmt: { confidenceThreshold: null } })
        .nmt.confidenceThreshold,
    ).toBe(-1.2);
    expect(
      normalizeModuleSettings({ nmt: { confidenceThreshold: "" } })
        .nmt.confidenceThreshold,
    ).toBe(-1.2);
    // Lam's saved -1.5 (2027-01-02 export) is an explicit admin
    // value: shown in the panel, never silently overwritten.
    expect(
      normalizeModuleSettings({ nmt: { confidenceThreshold: -1.5 } })
        .nmt.confidenceThreshold,
    ).toBe(-1.5);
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
    const paths = ["NMT", "NMT", "NMT", "NMT", "IMPROVED_RULES"];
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

describe("crash-safe diagnostic (Lam S23 Ultra, 2027-01-02)", () => {
  test("started without finish -> interrupted at the persisted line, logged once", () => {
    const storage = fakeStorage();
    let meta = beginNmtDiagnosticRun(
      "button", storage, new Date("2027-01-02T01:00:00.000Z"));
    // Line 1 done, line 2 persisted as in-progress, then the tab dies.
    meta = updateNmtDiagnosticRunProgress(
      meta, { currentLine: 2, completedLines: 1 }, storage);
    const reloaded = loadNmtDiagnosticRun(storage);
    const det = detectInterruptedNmtDiagnosticRun(reloaded, null);
    expect(det).toEqual({ interrupted: true, atLine: 2 });
    // The live run of the current page is never an interruption.
    expect(detectInterruptedNmtDiagnosticRun(reloaded, meta.runId)
      .interrupted).toBe(false);
    const marked = markNmtDiagnosticInterrupted(reloaded!, storage);
    expect(marked.status).toBe("interrupted");
    expect(marked.interruptionLogged).toBe(true);
    // Next reload: no duplicate detection / log entry.
    expect(detectInterruptedNmtDiagnosticRun(
      loadNmtDiagnosticRun(storage), null).interrupted).toBe(false);
    // Partial results stay visible, criterion undecided.
    const partial = [line("NMT", { run_id: meta.runId })];
    const { currentRun } = summarizeNmtDiagnosticRun(
      installedState(), partial, loadNmtDiagnosticRun(storage));
    expect(currentRun.status).toBe("interrupted");
    expect(currentRun.interruptedAtLine).toBe(2);
    expect(currentRun.completedLines).toBe(1);
    expect(currentRun.criterion.met).toBeNull();
    expect(currentRun.note).toContain("interrupted at line 2");
    expect(nmtDiagnosticNeedsRun(
      installedState(), partial, loadNmtDiagnosticRun(storage))).toBe(true);
  });

  test("normally finished run -> no false interruption alert", () => {
    const storage = fakeStorage();
    const meta = beginNmtDiagnosticRun("button", storage);
    finishNmtDiagnosticRun(meta, 5, "", storage);
    expect(detectInterruptedNmtDiagnosticRun(
      loadNmtDiagnosticRun(storage), null).interrupted).toBe(false);
  });

  test("light mode: pause/resume keeps one run, criterion at 5 lines", () => {
    const storage = fakeStorage();
    let meta = beginNmtDiagnosticRun(
      "light", storage, new Date("2027-01-02T01:10:00.000Z"),
      { mode: "light" });
    expect(meta.mode).toBe("light");
    const lines = [];
    for (let i = 0; i < 5; i++) {
      meta = updateNmtDiagnosticRunProgress(
        meta, { status: "running", currentLine: i + 1 }, storage);
      lines.push(line(i === 4 ? "IMPROVED_RULES" : "NMT",
        { run_id: meta.runId }));
      meta = i < 4
        ? pauseNmtDiagnosticRun(meta, i + 1, storage)
        : finishNmtDiagnosticRun(meta, 5, "", storage);
      if (i < 4) {
        // Paused between lines is resumable, never "interrupted".
        expect(loadNmtDiagnosticRun(storage)?.status).toBe("paused");
        expect(detectInterruptedNmtDiagnosticRun(
          loadNmtDiagnosticRun(storage), null).interrupted).toBe(false);
        const { currentRun } = summarizeNmtDiagnosticRun(
          installedState(), lines, loadNmtDiagnosticRun(storage));
        expect(currentRun.status).toBe("paused");
        expect(currentRun.nextLineIndex).toBe(i + 1);
      }
    }
    const { currentRun } = summarizeNmtDiagnosticRun(
      installedState(), lines, loadNmtDiagnosticRun(storage));
    expect(currentRun.status).toBe("completed");
    expect(currentRun.mode).toBe("light");
    expect(currentRun.passCount).toBe(4);
    expect(currentRun.criterion.met).toBe(true);
  });

  test("risk guardrail: mobile / low memory / no WebGPU -> light; desktop free", () => {
    const s23 = assessNmtDiagnosticRisk({
      userAgent: "Mozilla/5.0 (Linux; Android 14; SM-S918B) Mobile",
      deviceMemoryGb: 8, webgpuAdapter: true,
    });
    expect(s23.mobile).toBe(true);
    expect(s23.recommendLight).toBe(true);
    const desktop = assessNmtDiagnosticRisk({
      userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64)",
      deviceMemoryGb: 16, webgpuAdapter: true,
    });
    expect(desktop.constrained).toBe(false);
    expect(desktop.recommendLight).toBe(false);
    expect(assessNmtDiagnosticRisk({
      userAgent: "Mozilla/5.0 (Windows NT 10.0)",
      webgpuAdapter: false,
    }).recommendLight).toBe(true);
    expect(assessNmtDiagnosticRisk({
      userAgent: "Mozilla/5.0 (X11; Linux x86_64)",
      deviceMemoryGb: 4, webgpuAdapter: true,
    }).reasons).toContain("device_memory_4gb");
  });

  test("download marker: unfinished -> interrupted once, cleared -> silent", () => {
    const storage = fakeStorage();
    const marker = beginNmtHeavyOp("download", "hyMt", storage);
    expect(detectInterruptedNmtHeavyOp(loadNmtHeavyOp(storage), null))
      .toBe(true);
    expect(detectInterruptedNmtHeavyOp(loadNmtHeavyOp(storage), marker.id))
      .toBe(false);
    clearNmtHeavyOp(storage);
    expect(loadNmtHeavyOp(storage)).toBeNull();
    expect(detectInterruptedNmtHeavyOp(loadNmtHeavyOp(storage), null))
      .toBe(false);
  });
});

describe("crash breadcrumb + memory wiring (source)", () => {
  const legacy = readFileSync(
    new URL("./legacy.ts", import.meta.url), "utf8");
  const worker = readFileSync(
    new URL("./nmt-worker.js", import.meta.url), "utf8");
  const nmt = readFileSync(new URL("./nmt.ts", import.meta.url), "utf8");

  test("breadcrumb is awaited before each line reaches the model", () => {
    const run = legacy.slice(legacy.indexOf("runNmtExcerptDiagnostic"));
    const breadcrumbAt = run.indexOf("NMT_DIAGNOSTIC_LINE_STARTED");
    const translateAt = run.indexOf("translateLyricsLineAsync(line.source");
    expect(breadcrumbAt).toBeGreaterThan(-1);
    expect(translateAt).toBeGreaterThan(breadcrumbAt);
    expect(run).toContain("await nmtBreadcrumb");
    expect(run).toContain("NMT_DIAGNOSTIC_FINISHED");
    expect(run).toContain("releaseDictsForNmt()");
    expect(run).toContain("stopNmtWorker()");
    expect(run).toContain('maxNewTokens:moduleSettings.nmt.backend==="wasm"?64:96');
    expect(run).toContain("forceNmt:true");
    expect(run).toContain('moduleSettings.nmt.backend!=="wasm"');
  });

  test("worker: sequential load, dropped copies, disposed tensors, WebGPU gate", () => {
    expect(worker).not.toContain("Promise.all([\n      cachedJson");
    expect(worker).toContain("externalData = null");
    expect(worker).toContain("disposeTensor(logitsTensor)");
    expect(worker).toContain("webgpu_required");
    expect(worker).toContain("enableCpuMemArena: false");
  });

  test("main thread never materialises the 1.4 GB file to measure it", () => {
    expect(nmt).not.toContain("clone().blob()");
    expect(nmt).toContain("requireWebGpu");
  });

  test("backend failure: logged once, run stops, clear admin message", () => {
    // Exact error written to Admin → Error logs (source NMT).
    expect(legacy).toContain("NMT_BACKEND_FAILED");
    expect(legacy).toContain('source:"nmt",level:"error"');
    expect(legacy).toContain("NMT backend unavailable: ");
    // Diagnostic stops at the failing line instead of retrying all 5.
    const run = legacy.slice(legacy.indexOf("runNmtExcerptDiagnostic"));
    expect(run).toContain("isNmtBackendInitFailure(backendErr)");
    expect(run).toContain("nmtDiagBackendFailed");
    expect(run).toContain("resetNmtLoadFailure()");
    // Threshold shown saved/default in the panel.
    expect(legacy).toContain("nmtDiagThresholdDiffers");
    expect(legacy).toContain("NMT_DEFAULT_CONFIDENCE_THRESHOLD");
  });

  test("worker: only the asyncify wasm path is overridden, never the mjs", () => {
    expect(worker).toContain("ort.env.wasm.wasmPaths = { wasm: msg.wasmUrl }");
    expect(worker).not.toContain("mjs: msg.mjsUrl");
    expect(nmt).not.toContain("mjsUrl");
    expect(nmt).toContain("ort-wasm-asyncify-0.bin");
    expect(nmt).not.toContain("ort-wasm-jsep");
  });
});

/* Lam, 2027-01-02 (MatMulNBits / VK_ERROR_UNKNOWN on the S23):
 * the diagnostic forces real NMT inference, a failed backend is
 * marked per device/build instead of reloaded per line, and the
 * safe WebGPU device avoids the subgroup kernel. */
describe("MatMulNBits failure + forced diagnostic (2027-01-02)", () => {
  const legacy = readFileSync(new URL("./legacy.ts", import.meta.url), "utf8");
  const worker = readFileSync(new URL("./nmt-worker.js", import.meta.url), "utf8");

  test("exact S23 error classifies as backend failure", () => {
    const err =
      "failed to call OrtRun(). ERROR_CODE: 6, ERROR_MESSAGE: " +
      "Non-zero status code returned while running MatMulNBits node " +
      "'/model/layers.0/mlp/up_proj/MatMul_Quant'. " +
      "Status Message: Failed to create a WebGPU compute pipeline: " +
      "CreateComputePipelines failed with VK_ERROR_UNKNOWN";
    expect(isNmtBackendInitFailure(err)).toBe(true);
    expect(classifyNmtSkipReason(err)).toBe("backend_unavailable");
  });

  test("TM / phrase lines no longer count toward the diagnostic criterion", () => {
    const storage = fakeStorage();
    const meta = beginNmtDiagnosticRun("button", storage);
    const paths = ["NMT", "NMT", "TRANSLATION_MEMORY", "PHRASE_TABLE", "NMT"];
    const runLines = paths.map((path, i) =>
      line(path, { run_id: meta.runId, run_started_at: meta.startedAt,
        source: NMT_EXCERPT_LINES[i]?.source }));
    finishNmtDiagnosticRun(meta, 5, "", storage);
    const { currentRun } = summarizeNmtDiagnosticRun(
      installedState(), runLines, loadNmtDiagnosticRun(storage));
    expect(currentRun.passCount).toBe(3);
    expect(currentRun.criterion.met).toBe(false);
  });

  test("backend failure marker: same backend+build only", async () => {
    const diag = await import("./nmt-diagnostics");
    const storage = fakeStorage();
    diag.recordNmtBackendFailure(
      { backend: "auto", buildVersion: "v1", error: "VK_ERROR_UNKNOWN", runId: "r1" },
      storage);
    const marker = diag.loadNmtBackendFailure(storage);
    expect(marker?.error).toBe("VK_ERROR_UNKNOWN");
    expect(diag.nmtBackendFailureApplies(marker, "auto", "v1")).toBe(true);
    expect(diag.nmtBackendFailureApplies(marker, "wasm", "v1")).toBe(false);
    expect(diag.nmtBackendFailureApplies(marker, "auto", "v2")).toBe(false);
    diag.clearNmtBackendFailure(storage);
    expect(diag.loadNmtBackendFailure(storage)).toBeNull();
  });

  test("diagnostic forces NMT and reuses one light session", () => {
    const run = legacy.slice(legacy.indexOf("runNmtExcerptDiagnostic"));
    expect(run).toContain("forceNmt:true");
    expect(run).toContain("nmtBackendFailureApplies(marker,");
    expect(run).toContain("keepSession=light&&!error");
    expect(legacy).toContain('id="nmt-diag-retry-backend"');
    expect(legacy).toContain('id="nmt-diag-free-session"');
    expect(legacy).toContain("APP_BUILD_VERSION");
  });

  test("worker: safe device without subgroups, bounded caches, wasm choice", () => {
    expect(worker).toContain('"subgroups"');
    expect(worker).toContain('"subgroup-size-control"');
    expect(worker).toContain("device: safeDevice.device");
    expect(worker).toContain('validationMode: "basic"');
    expect(worker).toContain('storageBufferCacheMode: "disabled"');
    expect(worker).toContain('executionMode: "sequential"');
    expect(worker).toContain('graphOptimizationLevel: "basic"');
    expect(worker).toContain('msg.backend === "wasm"');
    expect(worker).toContain("crossOriginIsolated");
  });

  test("backend setting: default auto, saved choice + threshold preserved", () => {
    expect(normalizeModuleSettings({}).nmt.backend).toBe("auto");
    const saved = normalizeModuleSettings(
      { nmt: { backend: "wasm", confidenceThreshold: -1.5 } });
    expect(saved.nmt.backend).toBe("wasm");
    expect(saved.nmt.confidenceThreshold).toBe(-1.5);
    expect(normalizeModuleSettings({ nmt: { backend: "bogus" } }).nmt.backend)
      .toBe("auto");
  });

  test("wasm timeouts are bounded and honest", () => {
    const wasm = nmtTimeouts(10000, false, "wasm");
    expect(wasm.loadMs).toBe(300000);
    expect(wasm.totalMs).toBeGreaterThanOrEqual(300000);
  });
});
