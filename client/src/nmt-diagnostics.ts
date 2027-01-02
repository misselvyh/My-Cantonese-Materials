/* NMT routing diagnostics (Lam, 2027-01-01).
 *
 * Why this exists: on Lam's device the HY-MT1.5 q4 model was
 * downloaded, the runtime toggle enabled and WebGPU available,
 * yet every lyrics line still came from [IMPROVED_RULES] /
 * [FALLBACK_DICT] and nothing said why. The model cache, the
 * saved toggle and WebGPU live on that device, so the diagnosis
 * must be produced by the app itself, on that device:
 *  - Admin → Packages shows the real state read at load (saved
 *    toggle, model/tokenizer files present in the Cache API,
 *    WebGPU adapter probe);
 *  - every translated line records a trace (path, model,
 *    confidence, elapsed_ms, timeout, exact NMT skip reason)
 *    in a local ring buffer, visible/downloadable in admin;
 *  - a button runs the 5 excerpt lines Lam quoted, through the
 *    real pipeline, and shows their traces.
 * Nothing here fabricates an [NMT] trace: a line that fell back
 * is tagged with its real path and the exact skip reason. */

export type NmtSkipReason =
  | "" // NMT ran and produced the line
  | "runtime_disabled"
  | "model_not_installed"
  | "tokenizer_not_installed"
  | "translation_memory"
  | "phrase_table"
  | "manual_edit"
  | "timeout_load"
  | "timeout_first_token"
  | "timeout_total"
  | "backend_unavailable"
  | "exception"
  | "low_confidence_below_threshold";

/** Default NMT confidence threshold (mean log-prob/token) Lam
 *  asked for. The saved admin setting wins when it differs —
 *  her 2027-01-02 export carried -1.5, an explicitly saved
 *  value, so it is shown in the diagnostic panel next to this
 *  default instead of being silently overwritten. */
export const NMT_DEFAULT_CONFIDENCE_THRESHOLD = -1.2;

/** True when the NMT backend itself cannot run on this device
 *  (runtime/session load, missing WebGPU adapter under the
 *  mobile guardrail, wasm assets, dead worker — and, since
 *  Lam's 2027-01-02 light run, a WebGPU compute-pipeline
 *  creation failure at the first MatMulNBits dispatch:
 *  "failed to call OrtRun() … MatMulNBits …
 *  CreateComputePipelines failed with VK_ERROR_UNKNOWN" on
 *  her S23 Ultra / Adreno Vulkan driver, lines 2 and 3,
 *  session itself created fine): retrying the remaining
 *  diagnostic lines would only repeat the same failure (and
 *  reload the 1.4 GB session each time), so the run stops at
 *  that line with the exact error logged. Per-line failures
 *  (generation timeout, low confidence, model not installed)
 *  are not backend failures. */
export function isNmtBackendInitFailure(error: string): boolean {
  const e = String(error || "");
  return (
    e.startsWith("load_failed:") ||
    e.startsWith("backend_failed:") ||
    e.startsWith("webgpu_required") ||
    e.startsWith("wasm_load_failed:") ||
    e.startsWith("worker_error") ||
    e.startsWith("timeout_load") ||
    e.includes("no available backend found") ||
    e.includes("CreateComputePipelines failed") ||
    e.includes("VK_ERROR_UNKNOWN") ||
    (e.includes("MatMulNBits") && e.includes("OrtRun"))
  );
}

export interface NmtTraceLine {
  at: string; // ISO timestamp, device clock
  /** Set only for lines produced by an explicit diagnostic run
   *  (the 5 excerpt lines replayed at click time). Historical
   *  lines recorded before this field existed have no run id and
   *  must never be presented as a current diagnostic result. */
  run_id?: string;
  run_started_at?: string;
  source: string;
  target: string;
  /** Real path taken: TRANSLATION_MEMORY / NMT / IMPROVED_RULES /
   *  FALLBACK_DICT / PHRASE_TABLE / LOW_CONFIDENCE / MANUAL. */
  path: string;
  model: string | null;
  /** Mean log-prob/token for NMT lines; 0..1 score for rules. */
  confidence: number | null;
  elapsed_ms: number;
  /** Generation deadline that applied to this line (ms). */
  timeout_ms: number;
  first_token_deadline_ms: number;
  load_ms: number | null;
  device: string | null;
  nmt_skip_reason: NmtSkipReason;
  /** Full error (message + stack when available), never masked. */
  nmt_error: string;
  translation: string;
  /** Admin backend choice that applied ("auto"/"webgpu"/"wasm"). */
  backend?: string;
  /** Diagnostic only: TM / phrase table bypassed so the line
   *  really exercised inference (2027-01-02). */
  forced_nmt?: boolean;
}

/** The 5 excerpt lines Lam quoted on 2027-01-01 (EN). */
export const NMT_EXCERPT_LINES: { source: string; target: "en" }[] = [
  { source: "銀幕上那對伴侶 幾經給愛情愚弄", target: "en" },
  { source: "橋段俗套我都竟有眼淚暗湧 幼嫩如小童", target: "en" },
  { source: "成熟像我已是觀眾 替那一雙主角無緣而肉痛", target: "en" },
  { source: "告別再重逢 只有後悔沒有作用", target: "en" },
  { source: "何時 熱血的初戀已凍 活躍的花火也凍", target: "en" },
];

/** Classify a raw NMT attempt error into the exact skip reason.
 *  Error strings are produced by nmt.ts / nmt-worker.js:
 *  not_installed, tokenizer_not_installed, timeout_load_*,
 *  timeout_first_token_*, timeout_total_*, load_failed: …,
 *  worker_error: …, wasm_load_failed: …, or a bare exception. */
export function classifyNmtSkipReason(error: string): NmtSkipReason {
  const e = String(error || "");
  if (!e) return "";
  if (e === "not_installed" || e.startsWith("model_not_installed"))
    return "model_not_installed";
  if (e.startsWith("tokenizer_not_installed"))
    return "tokenizer_not_installed";
  if (e.startsWith("timeout_load")) return "timeout_load";
  if (e.startsWith("timeout_first_token")) return "timeout_first_token";
  if (e.startsWith("timeout_total") || /^timeout_\d+ms$/.test(e))
    return "timeout_total";
  if (e === "runtime_disabled") return "runtime_disabled";
  if (isNmtBackendInitFailure(e)) return "backend_unavailable";
  return "exception";
}

export const NMT_TRACE_KEY = "cantonese-nmt-trace-v1";
export const NMT_TRACE_MAX = 200;
export const NMT_DIAGNOSTIC_RUN_KEY = "cantonese-nmt-diagnostic-run-v1";

/** Metadata of the last explicit diagnostic run (the 5 excerpt
 *  lines replayed when the admin clicks the diagnostic button,
 *  or automatically right after the model download completes).
 *  Kept apart from the trace ring buffer so an export can say
 *  honestly "no diagnostic run has happened" instead of dressing
 *  up old history as a current result — Lam's 2027-01-02 export
 *  mixed a freshly installed model with 200 pre-install trace
 *  lines and no post-install run at all. */
export type NmtDiagnosticMode = "full" | "light";

export interface NmtDiagnosticRunMeta {
  runId: string;
  startedAt: string;
  finishedAt: string | null;
  /** "paused" = light mode between two lines (resumable, same
   *  run id); "interrupted" = a run still marked "running" was
   *  found on a later page load — the tab died mid-run (Lam,
   *  2027-01-02: Chrome "Aw, Snap" during the diagnostic on her
   *  S23 Ultra, with no trace anywhere). */
  status: "running" | "paused" | "interrupted" | "completed" | "failed";
  expectedLines: number;
  completedLines: number;
  error: string;
  /** "button" | "download" | "after_install" | "light" */
  trigger: string;
  /** Absent on runs recorded before 2027-01-02 (= "full"). */
  mode?: NmtDiagnosticMode;
  /** 1-based line currently being translated (persisted BEFORE
   *  the line starts, so a crash names the exact line). */
  currentLine?: number;
  updatedAt?: string;
  /** True once the interruption has been written to the admin
   *  error log, so reloads never duplicate the entry. */
  interruptionLogged?: boolean;
}

export function createNmtDiagnosticRunId(
  now: Date = new Date(),
  random: number = Math.random(),
): string {
  return `diag-${now.getTime().toString(36)}-${Math.floor(random * 1e9).toString(36)}`;
}

interface TraceStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function defaultStorage(): TraceStorage | null {
  try {
    return typeof localStorage !== "undefined" ? localStorage : null;
  } catch {
    return null;
  }
}

export function loadNmtTrace(
  storage: TraceStorage | null = defaultStorage(),
): NmtTraceLine[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(NMT_TRACE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as NmtTraceLine[]) : [];
  } catch {
    return [];
  }
}

/** Append one line to the on-device trace ring buffer. */
export function recordNmtTrace(
  line: NmtTraceLine,
  storage: TraceStorage | null = defaultStorage(),
): NmtTraceLine[] {
  const next = [...loadNmtTrace(storage), line].slice(-NMT_TRACE_MAX);
  if (storage) {
    try {
      storage.setItem(NMT_TRACE_KEY, JSON.stringify(next));
    } catch {
      /* trace is best-effort; translation never depends on it */
    }
  }
  return next;
}

export function clearNmtTrace(
  storage: TraceStorage | null = defaultStorage(),
): void {
  try {
    storage?.removeItem(NMT_TRACE_KEY);
    /* The run metadata goes with the trace: a cleared device
       must not keep claiming a current run whose lines are gone. */
    storage?.removeItem(NMT_DIAGNOSTIC_RUN_KEY);
  } catch {
    /* ignore */
  }
}

export function loadNmtDiagnosticRun(
  storage: TraceStorage | null = defaultStorage(),
): NmtDiagnosticRunMeta | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(NMT_DIAGNOSTIC_RUN_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as NmtDiagnosticRunMeta;
    return parsed && typeof parsed.runId === "string" && parsed.startedAt
      ? parsed
      : null;
  } catch {
    return null;
  }
}

function saveNmtDiagnosticRun(
  meta: NmtDiagnosticRunMeta,
  storage: TraceStorage | null,
): NmtDiagnosticRunMeta {
  if (storage) {
    try {
      storage.setItem(NMT_DIAGNOSTIC_RUN_KEY, JSON.stringify(meta));
    } catch {
      /* best-effort, like the trace itself */
    }
  }
  return meta;
}

/** Mark the start of a real diagnostic replay. Called before the
 *  first excerpt line is translated, so even a run that dies
 *  halfway is recorded as such (status "running"/"failed"),
 *  never silently replaced by older history. */
export function beginNmtDiagnosticRun(
  trigger: string,
  storage: TraceStorage | null = defaultStorage(),
  now: Date = new Date(),
  opts: { mode?: NmtDiagnosticMode } = {},
): NmtDiagnosticRunMeta {
  return saveNmtDiagnosticRun(
    {
      runId: createNmtDiagnosticRunId(now),
      startedAt: now.toISOString(),
      finishedAt: null,
      status: "running",
      expectedLines: NMT_EXCERPT_LINES.length,
      completedLines: 0,
      error: "",
      trigger: trigger || "button",
      mode: opts.mode || "full",
      currentLine: 0,
      updatedAt: now.toISOString(),
      interruptionLogged: false,
    },
    storage,
  );
}

/** Persist progress BEFORE a line starts (currentLine) and after
 *  it lands (completedLines): if the tab dies during the line,
 *  the next load knows exactly which line killed it and which
 *  results already exist in the trace. */
export function updateNmtDiagnosticRunProgress(
  meta: NmtDiagnosticRunMeta,
  patch: {
    currentLine?: number;
    completedLines?: number;
    status?: NmtDiagnosticRunMeta["status"];
  },
  storage: TraceStorage | null = defaultStorage(),
  now: Date = new Date(),
): NmtDiagnosticRunMeta {
  return saveNmtDiagnosticRun(
    { ...meta, ...patch, updatedAt: now.toISOString() },
    storage,
  );
}

/** Light mode between lines: the run stays resumable under the
 *  same run id instead of being closed as a 1-line "result". */
export function pauseNmtDiagnosticRun(
  meta: NmtDiagnosticRunMeta,
  completedLines: number,
  storage: TraceStorage | null = defaultStorage(),
  now: Date = new Date(),
): NmtDiagnosticRunMeta {
  return saveNmtDiagnosticRun(
    {
      ...meta,
      status: "paused",
      completedLines,
      currentLine: 0,
      updatedAt: now.toISOString(),
    },
    storage,
  );
}

/** A run still "running" that is not the live run of this page
 *  load means the previous page died mid-diagnostic (tab crash /
 *  OOM kill): a normal finish, pause or failure always rewrites
 *  the status before the page can go away. */
export function detectInterruptedNmtDiagnosticRun(
  meta: NmtDiagnosticRunMeta | null,
  liveRunId: string | null,
): { interrupted: boolean; atLine: number } {
  if (!meta || meta.status !== "running" || meta.runId === liveRunId)
    return { interrupted: false, atLine: 0 };
  const atLine = Math.min(
    meta.expectedLines || NMT_EXCERPT_LINES.length,
    Math.max(1, meta.currentLine || meta.completedLines + 1),
  );
  return { interrupted: true, atLine };
}

/** Mark the interruption once (status + logged flag) so the
 *  admin panel shows it and later reloads never re-log it. */
export function markNmtDiagnosticInterrupted(
  meta: NmtDiagnosticRunMeta,
  storage: TraceStorage | null = defaultStorage(),
  now: Date = new Date(),
): NmtDiagnosticRunMeta {
  return saveNmtDiagnosticRun(
    {
      ...meta,
      status: "interrupted",
      finishedAt: now.toISOString(),
      updatedAt: now.toISOString(),
      interruptionLogged: true,
      error:
        meta.error ||
        "interrupted at line " +
          detectInterruptedNmtDiagnosticRun(meta, null).atLine +
          " (tab crash / probable memory limit)",
    },
    storage,
  );
}

/* ---- Heavy-operation marker (model download) ----
 * Same principle as the diagnostic run: a marker written before
 * the heavy work and cleared on normal finish. A marker found
 * on a later load = the tab died during the operation. */
export const NMT_HEAVY_OP_KEY = "cantonese-nmt-heavy-op-v1";

export interface NmtHeavyOpMarker {
  kind: string; // "download"
  id: string;
  startedAt: string;
  detail: string;
}

export function beginNmtHeavyOp(
  kind: string,
  detail: string,
  storage: TraceStorage | null = defaultStorage(),
  now: Date = new Date(),
): NmtHeavyOpMarker {
  const marker: NmtHeavyOpMarker = {
    kind,
    id: createNmtDiagnosticRunId(now),
    startedAt: now.toISOString(),
    detail: detail || "",
  };
  if (storage) {
    try {
      storage.setItem(NMT_HEAVY_OP_KEY, JSON.stringify(marker));
    } catch {
      /* best-effort */
    }
  }
  return marker;
}

export function loadNmtHeavyOp(
  storage: TraceStorage | null = defaultStorage(),
): NmtHeavyOpMarker | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(NMT_HEAVY_OP_KEY);
    const parsed = raw ? (JSON.parse(raw) as NmtHeavyOpMarker) : null;
    return parsed && parsed.id && parsed.kind ? parsed : null;
  } catch {
    return null;
  }
}

export function clearNmtHeavyOp(
  storage: TraceStorage | null = defaultStorage(),
): void {
  try {
    storage?.removeItem(NMT_HEAVY_OP_KEY);
  } catch {
    /* ignore */
  }
}

export function detectInterruptedNmtHeavyOp(
  marker: NmtHeavyOpMarker | null,
  liveId: string | null,
): boolean {
  return !!marker && marker.id !== liveId;
}

/* ---- Mobile / constrained-memory guardrail ----
 * The 1.4 GB q4 session plus the app can exceed a phone tab's
 * memory budget even on a flagship (S23 Ultra crash,
 * 2027-01-02). Detect the constrained case and recommend the
 * light one-line-at-a-time mode; desktop is never blocked. */
export interface NmtDiagnosticRisk {
  mobile: boolean;
  constrained: boolean;
  recommendLight: boolean;
  reasons: string[];
}

export function assessNmtDiagnosticRisk(env: {
  userAgent?: string;
  deviceMemoryGb?: number | null;
  hardwareConcurrency?: number | null;
  coarsePointer?: boolean;
  webgpuAdapter?: boolean | null;
}): NmtDiagnosticRisk {
  const ua = String(env.userAgent || "");
  const mobile =
    /Android|iPhone|iPad|iPod|Mobile/i.test(ua) ||
    (!!env.coarsePointer && /Macintosh/i.test(ua)); // iPad desktop UA
  const reasons: string[] = [];
  if (mobile) reasons.push("mobile");
  if (
    typeof env.deviceMemoryGb === "number" &&
    env.deviceMemoryGb > 0 &&
    env.deviceMemoryGb <= 4
  )
    reasons.push("device_memory_" + env.deviceMemoryGb + "gb");
  if (env.webgpuAdapter === false) reasons.push("no_webgpu_adapter");
  const constrained =
    mobile ||
    reasons.includes("no_webgpu_adapter") ||
    reasons.some((r) => r.startsWith("device_memory_"));
  return {
    mobile,
    constrained,
    recommendLight: constrained,
    reasons,
  };
}

export function finishNmtDiagnosticRun(
  meta: NmtDiagnosticRunMeta,
  completedLines: number,
  error: string,
  storage: TraceStorage | null = defaultStorage(),
  now: Date = new Date(),
): NmtDiagnosticRunMeta {
  return saveNmtDiagnosticRun(
    {
      ...meta,
      finishedAt: now.toISOString(),
      status: error ? "failed" : "completed",
      completedLines,
      error: error || "",
    },
    storage,
  );
}

export interface NmtDiagnosticState {
  /** App build running on this device (cache check). */
  buildVersion?: string;
  /** Admin backend choice: "auto" | "webgpu" | "wasm". */
  backend?: string;
  /** Saved toggle value actually used for routing on this device. */
  runtimeEnabled: boolean;
  /** Device-local mirror of the toggle (survives a failed startup
   *  settings load); null when never written. */
  runtimeEnabledMirror: boolean | null;
  timeoutMs: number;
  confidenceThreshold: number;
  model: {
    state: string;
    downloadedBytes: number;
    downloadedAt: string | null;
    missingFiles: string[];
    error: string;
  };
  tokenizer: {
    state: string;
    missingFiles: string[];
    error: string;
  };
  webgpu: {
    available: boolean;
    adapter: boolean;
    device: string;
    error: string;
  };
}

export interface NmtDiagnosticRunSummary {
  /** True only when an explicit diagnostic run really happened
   *  and still describes the current installation. */
  ran: boolean;
  isCurrent: boolean;
  status:
    | "not_run"
    | "running"
    | "paused"
    | "interrupted"
    | "completed"
    | "failed"
    | "stale";
  mode: NmtDiagnosticMode;
  /** 1-based line the run died on (interrupted only, else 0). */
  interruptedAtLine: number;
  /** 0-based index of the next line to run in light mode. */
  nextLineIndex: number;
  runId: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  trigger: string;
  expectedLines: number;
  completedLines: number;
  /** Lines of this run really produced by [NMT] inference.
   *  The diagnostic forces the NMT path (TM / phrase table
   *  bypassed), so the criterion measures inference only;
   *  TM stays acceptable in production, not here. */
  passCount: number;
  criterion: { required: number; total: number; met: boolean | null };
  /** Why this is / is not a current result, in plain words. */
  note: string;
  lines: NmtTraceLine[];
}

/** Split the trace into the current diagnostic run (lines tagged
 *  with the last run id, replayed at click time) and everything
 *  older. A run that predates the current model installation —
 *  or a device with only pre-install history, as in Lam's
 *  2027-01-02 export — is reported as NOT a current result:
 *  its lines stay in history, never dressed up as the outcome
 *  of the installed model. */
export function summarizeNmtDiagnosticRun(
  state: NmtDiagnosticState,
  trace: NmtTraceLine[],
  runMeta: NmtDiagnosticRunMeta | null,
): { currentRun: NmtDiagnosticRunSummary; historyTrace: NmtTraceLine[] } {
  const total = NMT_EXCERPT_LINES.length;
  const required = 4;
  const notRun = (note: string): NmtDiagnosticRunSummary => ({
    ran: false,
    isCurrent: false,
    status: "not_run",
    runId: null,
    startedAt: null,
    finishedAt: null,
    trigger: "",
    mode: "full" as NmtDiagnosticMode,
    interruptedAtLine: 0,
    nextLineIndex: 0,
    expectedLines: total,
    completedLines: 0,
    passCount: 0,
    criterion: { required, total, met: null },
    note,
    lines: [],
  });
  if (!runMeta) {
    return {
      currentRun: notRun(
        "No diagnostic run has happened on this device yet: the " +
          "history below predates any run (and may predate the model " +
          "installation) and is not a current result. Press " +
          "“Run diagnostic on the 5 excerpt lines”.",
      ),
      historyTrace: trace,
    };
  }
  const runLines = trace.filter((l) => l.run_id === runMeta.runId);
  const historyTrace = trace.filter((l) => l.run_id !== runMeta.runId);
  const downloadedAt = state.model.downloadedAt
    ? Date.parse(state.model.downloadedAt)
    : NaN;
  const startedAt = Date.parse(runMeta.startedAt);
  const predatesInstall =
    Number.isFinite(downloadedAt) &&
    Number.isFinite(startedAt) &&
    startedAt < downloadedAt;
  if (predatesInstall || state.model.state !== "installed") {
    return {
      currentRun: {
        ...notRun(
          predatesInstall
            ? "The last diagnostic run (" +
                runMeta.startedAt +
                ") predates the current model installation (" +
                state.model.downloadedAt +
                "), so it is kept in history only and is not a " +
                "current result. Run the diagnostic again."
            : "The model is not currently installed, so the last " +
                "diagnostic run (" +
                runMeta.startedAt +
                ") is kept in history only and is not a current " +
                "result.",
        ),
        status: "stale",
        runId: runMeta.runId,
        startedAt: runMeta.startedAt,
        finishedAt: runMeta.finishedAt,
        trigger: runMeta.trigger,
      },
      historyTrace: trace,
    };
  }
  const passCount = runLines.filter((l) => l.path === "NMT").length;
  const complete =
    runMeta.status === "completed" && runLines.length >= total;
  return {
    currentRun: {
      ran: true,
      isCurrent: true,
      status: runMeta.status,
      runId: runMeta.runId,
      startedAt: runMeta.startedAt,
      finishedAt: runMeta.finishedAt,
      trigger: runMeta.trigger,
      mode: runMeta.mode || "full",
      interruptedAtLine:
        runMeta.status === "interrupted"
          ? Math.min(
              total,
              Math.max(1, runMeta.currentLine || runLines.length + 1),
            )
          : 0,
      nextLineIndex: Math.min(total, runLines.length),
      expectedLines: runMeta.expectedLines || total,
      completedLines: runLines.length,
      passCount,
      criterion: {
        required,
        total,
        met: complete ? passCount >= required : null,
      },
      note: complete
        ? "Current diagnostic run: the 5 excerpt lines were replayed " +
          "at " +
          runMeta.startedAt +
          " on this device, after the model installation."
        : runMeta.status === "interrupted"
          ? "Diagnostic interrupted at line " +
            Math.min(
              total,
              Math.max(1, runMeta.currentLine || runLines.length + 1),
            ) +
            " of " +
            total +
            " — the tab most likely crashed (memory limit) during " +
            "that line. The lines below are the partial results " +
            "recorded before the crash; resume line by line in " +
            "light mode."
          : runMeta.status === "paused"
            ? "Light diagnostic in progress: " +
              runLines.length +
              " of " +
              total +
              " lines done, one at a time. Run the next line to " +
              "continue this same run."
            : "Diagnostic run started at " +
              runMeta.startedAt +
              " but did not complete all " +
              total +
              " lines" +
              (runMeta.error ? " (" + runMeta.error + ")" : "") +
              "; only the lines below belong to it.",
      lines: runLines,
    },
    historyTrace,
  };
}

/** True when a fresh replay is needed before any export can be
 *  called a current result (no run, stale run, or incomplete). */
export function nmtDiagnosticNeedsRun(
  state: NmtDiagnosticState,
  trace: NmtTraceLine[],
  runMeta: NmtDiagnosticRunMeta | null,
): boolean {
  const { currentRun } = summarizeNmtDiagnosticRun(state, trace, runMeta);
  return !(
    currentRun.ran &&
    currentRun.status === "completed" &&
    currentRun.completedLines >= currentRun.expectedLines
  );
}


/* ---- Backend failure marker (per device + build) ----
 * A backend that failed identically (e.g. MatMulNBits pipeline
 * creation on Adreno/Vulkan) must not be reloaded line after
 * line: the failure is remembered on this device for this app
 * build and this backend choice, the diagnostic stops cleanly
 * with the reason, and only an explicit admin retry (button),
 * a backend-choice change or a new build tries again. */
export const NMT_BACKEND_FAILURE_KEY = "cantonese-nmt-backend-failure-v1";

export interface NmtBackendFailure {
  backend: string;
  buildVersion: string;
  error: string;
  at: string;
  runId: string;
}

export function recordNmtBackendFailure(
  failure: Omit<NmtBackendFailure, "at">,
  storage: TraceStorage | null = defaultStorage(),
  now: Date = new Date(),
): NmtBackendFailure {
  const entry = { ...failure, at: now.toISOString() };
  if (storage) {
    try {
      storage.setItem(NMT_BACKEND_FAILURE_KEY, JSON.stringify(entry));
    } catch {
      /* best-effort, like the trace */
    }
  }
  return entry;
}

export function loadNmtBackendFailure(
  storage: TraceStorage | null = defaultStorage(),
): NmtBackendFailure | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(NMT_BACKEND_FAILURE_KEY);
    const parsed = raw ? (JSON.parse(raw) as NmtBackendFailure) : null;
    return parsed && parsed.backend && parsed.error ? parsed : null;
  } catch {
    return null;
  }
}

export function clearNmtBackendFailure(
  storage: TraceStorage | null = defaultStorage(),
): void {
  try {
    storage?.removeItem(NMT_BACKEND_FAILURE_KEY);
  } catch {
    /* ignore */
  }
}

/** The remembered failure applies only to the same backend
 *  choice on the same build: switching to WASM (or deploying a
 *  fix) is exactly the fresh attempt the admin intends. */
export function nmtBackendFailureApplies(
  failure: NmtBackendFailure | null,
  backend: string,
  buildVersion: string,
): boolean {
  return (
    !!failure &&
    failure.backend === backend &&
    failure.buildVersion === buildVersion
  );
}

/** The diagnostic table Lam asked for, as data: five questions,
 *  answered from state read on this device at load — never from
 *  static text. `currentRun` is the replayed 5-line result (or
 *  an explicit not_run / stale statement); `historyTrace` is
 *  everything older. `trace` mirrors the current run's lines
 *  only, so an old export reader can never mistake pre-install
 *  history for the current result. */
export function buildNmtDiagnosticReport(
  state: NmtDiagnosticState,
  trace: NmtTraceLine[],
  runMeta: NmtDiagnosticRunMeta | null = loadNmtDiagnosticRun(),
) {
  const { currentRun, historyTrace } = summarizeNmtDiagnosticRun(
    state,
    trace,
    runMeta,
  );
  return {
    schemaVersion: 4,
    generatedAt: new Date().toISOString(),
    questions: {
      runtimeToggleEnabled: state.runtimeEnabled,
      runtimeToggleMirror: state.runtimeEnabledMirror,
      modelInstalled: state.model.state === "installed",
      tokenizerInstalled: state.tokenizer.state === "installed",
      webgpuAvailable: state.webgpu.available,
      webgpuAdapter: state.webgpu.adapter,
    },
    state,
    currentRun,
    historyTrace,
    trace: currentRun.lines,
  };
}
