/* Forced admin NMT validation (Lam, 2026-12-31).
 *
 * Pure helpers, shared by the admin validation panel
 * (legacy.ts, ?validate_nmt=1), the eval harness
 * (eval/run.ts -> eval/nmt_validation.json) and unit tests.
 * Nothing here fabricates an NMT result: when the model is
 * not downloaded on the device, the report says not_run and
 * the case traces are the honest fallback pipeline traces. */

/** hunyuan_v1_dense (HY-MT1.5) is only supported by
 *  Transformers.js from v4.2.0 (huggingface/transformers.js
 *  PR #1382). */
export const TRANSFORMERS_JS_REQUIRED_VERSION = "4.2.0";

/** @huggingface/transformers is NOT installed in this
 *  artifact: adding ^4.2.0 / 4.2.0 / latest through the
 *  reviewed package installer fails (2026-12-31) because it
 *  needs detect-libc / @huggingface/tokenizers versions
 *  other than the ones pinned in the artifact's reviewed
 *  package tree. The same q4 model therefore runs directly
 *  on onnxruntime-web 1.31.1 + @huggingface/tokenizers in a
 *  Web Worker (nmt.ts / nmt-worker.js), which does not care
 *  about the Transformers.js model_type registry. */
export const TRANSFORMERS_JS_INSTALLED_VERSION: string | null = null;
export const TRANSFORMERS_JS_INSTALL_ERROR =
  "not installed: @huggingface/transformers ^4.2.0 / 4.2.0 / latest cannot be added to this artifact's reviewed package tree (detect-libc and @huggingface/tokenizers version conflicts, verified 2026-12-31); HY-MT1.5 q4 runs directly on onnxruntime-web 1.31.1 + @huggingface/tokenizers instead";

export function compareVersions(a: string, b: string): number {
  const pa = String(a).replace(/^[^0-9]*/, "").split(".").map((n) => parseInt(n, 10) || 0);
  const pb = String(b).replace(/^[^0-9]*/, "").split(".").map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff) return diff;
  }
  return 0;
}

/** Gate that fails below 4.2.0 — including "not installed". */
export function transformersVersionSatisfies(
  version: string | null | undefined,
  required: string = TRANSFORMERS_JS_REQUIRED_VERSION,
): boolean {
  if (!version) return false;
  return compareVersions(version, required) >= 0;
}

export interface WebGpuProbe {
  /** navigator.gpu exists */
  available: boolean;
  /** requestAdapter() returned an adapter */
  adapter: boolean;
  device: "webgpu" | "wasm";
  /** Clear reason when falling back to WASM, "" on WebGPU. */
  error: string;
}

interface GpuLike {
  requestAdapter?: () => Promise<unknown>;
}

/** Explicit WebGPU error handling (no navigator.gpu / no
 *  adapter / adapter request throws -> WASM with a clear
 *  reason, never a crash). Injectable for tests. */
export async function probeWebGpu(
  nav: { gpu?: GpuLike } | undefined | null =
    typeof navigator !== "undefined"
      ? (navigator as { gpu?: GpuLike })
      : undefined,
): Promise<WebGpuProbe> {
  if (!nav || !nav.gpu) {
    return {
      available: false, adapter: false, device: "wasm",
      error: "WebGPU not available (navigator.gpu missing) — falling back to WASM",
    };
  }
  try {
    const adapter = nav.gpu.requestAdapter
      ? await nav.gpu.requestAdapter()
      : null;
    if (!adapter) {
      return {
        available: true, adapter: false, device: "wasm",
        error: "WebGPU present but no GPU adapter — falling back to WASM",
      };
    }
    return { available: true, adapter: true, device: "webgpu", error: "" };
  } catch (error) {
    return {
      available: true, adapter: false, device: "wasm",
      error: `WebGPU adapter request failed (${error instanceof Error ? error.message : String(error)}) — falling back to WASM`,
    };
  }
}

/** Where a failed NMT attempt lands: always the improved
 *  offline rules for that line, visibly, never a crash and
 *  never a fabricated NMT trace. */
export function nmtFallbackPath(error: string): {
  path: "IMPROVED_RULES";
  reason: string;
} {
  return {
    path: "IMPROVED_RULES",
    reason: error || "not_installed",
  };
}

export interface NmtValidationCase {
  source: string;
  target: "en" | "fr" | "zh";
  expectedPath: "NMT" | "TRANSLATION_MEMORY";
}

export const NMT_VALIDATION_CASES: NmtValidationCase[] = [
  { source: "銀幕上那對伴侶", target: "en", expectedPath: "NMT" },
  { source: "橋段俗套我都竟有眼淚暗湧", target: "fr", expectedPath: "NMT" },
  { source: "替那一雙主角無緣而肉痛", target: "fr", expectedPath: "NMT" },
  // TM stays first: a known expression never goes to NMT.
  { source: "心扉", target: "en", expectedPath: "TRANSLATION_MEMORY" },
];

export interface NmtValidationResult {
  source: string;
  target: string;
  expectedPath: string;
  translation: string;
  path: string;
  model: string | null;
  confidence: number | null;
  elapsed_ms: number;
  downloaded_bytes: number;
  device: string | null;
  nmt_error: string;
  checks: Record<string, boolean>;
  passed: boolean;
}

const CJK_RE = /[㐀-鿿豈-﫿]/;
const BANNED = ["surname", "quarter", "meat ache", "common you", "ability", "yes how"];

export function evaluateValidationCase(
  testCase: NmtValidationCase,
  result: {
    translation: string;
    path: string;
    model?: string | null;
    confidence?: number | null;
    elapsedMs?: number;
    downloadedBytes?: number;
    device?: string | null;
    nmtError?: string;
  },
): NmtValidationResult {
  const translation = String(result.translation || "");
  const lower = translation.toLowerCase();
  const checks: Record<string, boolean> = {
    expectedPath: result.path === testCase.expectedPath,
    noCjkResidue: testCase.target === "zh" ? true : !CJK_RE.test(translation),
    noBannedGloss: !BANNED.some((b) => lower.includes(b)),
    // "well up" alone is a fragment, not a translation.
    notWellUpAlone: lower.replace(/[^a-z ]/g, "").trim() !== "well up",
    nonEmpty: translation.trim().length > 0,
  };
  if (testCase.expectedPath === "NMT") {
    checks.modelIsHyMt = !!result.model && result.model.includes("HY-MT1.5-1.8B-ONNX");
    checks.confidenceExposed =
      typeof result.confidence === "number" && Number.isFinite(result.confidence);
    checks.elapsedMsExposed = (result.elapsedMs || 0) > 0;
    // ~1.34-1.42 GB of q4 weights really downloaded.
    checks.downloadedBytesReal = (result.downloadedBytes || 0) > 1_000_000_000;
  }
  return {
    source: testCase.source,
    target: testCase.target,
    expectedPath: testCase.expectedPath,
    translation,
    path: result.path,
    model: result.model ?? null,
    confidence: result.confidence ?? null,
    elapsed_ms: result.elapsedMs || 0,
    downloaded_bytes: result.downloadedBytes || 0,
    device: result.device ?? null,
    nmt_error: result.nmtError || "",
    checks,
    passed: Object.values(checks).every(Boolean),
  };
}

export interface NmtValidationReport {
  generatedAt: string;
  /** "passed" only when every case really passed;
   *  "not_run" when the model is not downloaded here;
   *  "failed" when it ran (or was forced) and a case failed. */
  status: "passed" | "failed" | "not_run";
  reason: string;
  transformersJs: {
    required: string;
    installed: string | null;
    satisfies: boolean;
    error: string;
  };
  runtime: string;
  webgpu: WebGpuProbe;
  model: {
    repo: string;
    state: string;
    downloadedBytes: number;
    downloadedAt: string | null;
  };
  cases: NmtValidationResult[];
}

export function buildNmtValidationReport(input: {
  webgpu: WebGpuProbe;
  modelState: string;
  downloadedBytes: number;
  downloadedAt: string | null;
  cases: NmtValidationResult[];
  downloadError?: string;
}): NmtValidationReport {
  const allPassed = input.cases.length > 0 && input.cases.every((c) => c.passed);
  const modelRan = input.cases.some((c) => c.path === "NMT");
  const status: NmtValidationReport["status"] = allPassed
    ? "passed"
    : !modelRan && input.modelState !== "installed"
      ? "not_run"
      : "failed";
  const reason = allPassed
    ? "all 4 validation cases passed (3 NMT + 1 translation memory)"
    : status === "not_run"
      ? `model not downloaded on this device (state=${input.modelState}${input.downloadError ? `, download error: ${input.downloadError}` : ""}); traces below are the honest fallback pipeline, no NMT result is claimed`
      : "model was available but at least one validation case failed its checks (see cases[].checks)";
  return {
    generatedAt: new Date().toISOString(),
    status,
    reason,
    transformersJs: {
      required: TRANSFORMERS_JS_REQUIRED_VERSION,
      installed: TRANSFORMERS_JS_INSTALLED_VERSION,
      satisfies: transformersVersionSatisfies(TRANSFORMERS_JS_INSTALLED_VERSION),
      error: TRANSFORMERS_JS_INSTALL_ERROR,
    },
    runtime: "onnxruntime-web 1.31.1 + @huggingface/tokenizers 0.3.0 (Web Worker, WebGPU or WASM)",
    webgpu: input.webgpu,
    model: {
      repo: "onnx-community/HY-MT1.5-1.8B-ONNX",
      state: input.modelState,
      downloadedBytes: input.downloadedBytes,
      downloadedAt: input.downloadedAt,
    },
    cases: input.cases,
  };
}
