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
  | "exception"
  | "low_confidence_below_threshold";

export interface NmtTraceLine {
  at: string; // ISO timestamp, device clock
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
  return "exception";
}

export const NMT_TRACE_KEY = "cantonese-nmt-trace-v1";
export const NMT_TRACE_MAX = 200;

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
  } catch {
    /* ignore */
  }
}

export interface NmtDiagnosticState {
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

/** The diagnostic table Lam asked for, as data: five questions,
 *  answered from state read on this device at load — never from
 *  static text. */
export function buildNmtDiagnosticReport(
  state: NmtDiagnosticState,
  trace: NmtTraceLine[],
): {
  generatedAt: string;
  questions: {
    runtimeToggleEnabled: boolean;
    runtimeToggleMirror: boolean | null;
    modelInstalled: boolean;
    tokenizerInstalled: boolean;
    webgpuAvailable: boolean;
    webgpuAdapter: boolean;
  };
  state: NmtDiagnosticState;
  trace: NmtTraceLine[];
} {
  return {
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
    trace,
  };
}
