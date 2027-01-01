/* HY-MT1.5-1.8B-ONNX q4 neural translation (Lam, decision
 * changed 2026-12-31: single model, OPUS-MT pivot abandoned).
 *
 * Runtime: onnxruntime-web 1.31.1 + @huggingface/tokenizers
 * 0.3.0 are installed in this artifact (approved). The
 * Transformers.js package itself cannot be installed here: its
 * sharp dependency requires a detect-libc version that
 * conflicts with the reviewed package tree (verified
 * 2026-12-31). The text-generation pipeline therefore runs
 * directly on ONNX Runtime Web in a Web Worker
 * (nmt-worker.js, emitted as a static asset), with the model
 * card's chat prompt, greedy decoding, KV cache and mean
 * log-probability confidence — the same computation
 * Transformers.js would perform.
 *
 * Model: onnx-community/HY-MT1.5-1.8B-ONNX, q4
 * (onnx/model_q4.onnx + model_q4.onnx_data ≈ 1.41 GB +
 * tokenizer). It is NEVER downloaded automatically: only an
 * explicit click in Admin → Packages downloads it into the
 * Cache API on this device (resumable per file, progress,
 * real downloaded size + date in IndexedDB), so phones and
 * the shared link are unaffected. No network at translation
 * time. Pipeline order stays [TRANSLATION_MEMORY] → [NMT] →
 * [IMPROVED_RULES] → [FALLBACK_DICT]; per-line timeout
 * (default 10 s) terminates the worker and falls back
 * visibly, confidence below the admin threshold becomes
 * [LOW_CONFIDENCE]. No [NMT] trace is produced unless the
 * model is really downloaded and really ran. */

// Runtime sources inlined as text (the artifact build allows
// exactly one JS bundle in dist, so the worker and the ORT /
// tokenizer modules cannot ship as separate .js assets).
// They are only turned into Blob URLs when inference first
// runs — i.e. after the admin downloaded the model — so
// phones and the shared link never execute them. The 29.5 MB
// JSEP .wasm exceeds the 25 MiB (26,214,400 B) publishable-file
// limit, so it ships split into three <10 MB parts (byte-identical
// when concatenated, sha256 5ab83617…201ff8f) and is reassembled
// into a Blob URL on this device only when inference first runs.
// No .onnx model weights are bundled: HY-MT1.5 downloads on click.
import workerSource from "./nmt-worker.js" with { type: "text" };
import ortSource from "../../node_modules/onnxruntime-web/dist/ort.webgpu.bundle.min.mjs" with { type: "text" };
import tokenizerSource from "../../node_modules/@huggingface/tokenizers/dist/tokenizers.min.mjs" with { type: "text" };
import wasmMjsSource from "../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.jsep.mjs" with { type: "text" };
import wasmPart0 from "./assets/nmt/ort-wasm-jsep-0.bin" with { type: "file" };
import wasmPart1 from "./assets/nmt/ort-wasm-jsep-1.bin" with { type: "file" };
import wasmPart2 from "./assets/nmt/ort-wasm-jsep-2.bin" with { type: "file" };

const wasmPartUrls = [wasmPart0, wasmPart1, wasmPart2] as unknown as string[];
let wasmBlobUrlPromise: Promise<string> | null = null;

/** Reassemble the split JSEP .wasm (see header) into one Blob URL
 *  for the worker. Parts are same-origin static assets; this runs
 *  only after the admin downloaded the model on this device. */
function assembledWasmUrl(): Promise<string> {
  if (!wasmBlobUrlPromise) {
    wasmBlobUrlPromise = (async () => {
      const parts: Blob[] = [];
      for (const partUrl of wasmPartUrls) {
        const response = await fetch(new URL(partUrl, document.baseURI).href);
        if (!response.ok) throw new Error(`wasm part: HTTP ${response.status}`);
        parts.push(await response.blob());
      }
      return URL.createObjectURL(
        new Blob(parts, { type: "application/wasm" }),
      );
    })().catch((error) => {
      wasmBlobUrlPromise = null;
      throw error;
    });
  }
  return wasmBlobUrlPromise;
}

function blobModuleUrl(source: unknown): string {
  return URL.createObjectURL(
    new Blob([source as unknown as string], { type: "text/javascript" }),
  );
}

export type NmtModelId = "hyMt" | "tokenizer";
export type NmtModelState =
  | "not_installed"
  | "downloading"
  | "installed"
  | "error"
  | "unavailable";

export interface NmtModelInfo {
  id: NmtModelId;
  label: string;
  repo: string | null;
  files: string[];
  /** Approximate q4 download size in bytes (shown before the
   *  click; the real downloaded size replaces it afterwards). */
  approxBytes: number;
  note: string;
}

export const NMT_MODEL_REPO = "onnx-community/HY-MT1.5-1.8B-ONNX";
export const NMT_MODEL_LABEL = "onnx-community/HY-MT1.5-1.8B-ONNX (q4)";

const MODEL_FILES = [
  "config.json",
  "generation_config.json",
  "tokenizer_config.json",
  "tokenizer.json",
  "onnx/model_q4.onnx",
  "onnx/model_q4.onnx_data",
];

export function nmtModels(): NmtModelInfo[] {
  return [
    {
      id: "hyMt",
      label: "HY-MT1.5-1.8B-ONNX (q4)",
      repo: NMT_MODEL_REPO,
      files: MODEL_FILES,
      // model_q4.onnx_data 1,405,788,224 + graph + tokenizer
      // (verified on HuggingFace 2026-12-31).
      approxBytes: 1_415_000_000,
      note: "Single model for Cantonese → English / French / Traditional Chinese. Desktop-first: ≈1.4 GB, downloaded only on click, cached on this device only. WebGPU when available, WASM otherwise, 10 s per-line timeout → improved rules.",
    },
    {
      id: "tokenizer",
      label: "HY-MT tokenisation",
      repo: null,
      files: [],
      approxBytes: 0,
      note: "tokenizer.json + tokenizer_config.json download together with the model (@huggingface/tokenizers runtime is installed in the app).",
    },
  ];
}

/** The ONNX runtime packages are installed in this artifact;
 *  inference runs once the model itself is downloaded. */
export const NMT_RUNTIME_AVAILABLE = true;
export const NMT_RUNTIME_NOTE =
  "Runtime installed: onnxruntime-web 1.31.1 + @huggingface/tokenizers 0.3.0, inference in a Web Worker (WebGPU, WASM fallback). Transformers.js >= 4.2.0 (required for hunyuan_v1_dense) is not installed: adding it conflicts with the reviewed package tree (detect-libc / @huggingface/tokenizers, verified 2026-12-31), so the text-generation pipeline runs directly on ONNX Runtime Web. The HY-MT1.5-1.8B q4 model (≈1.4 GB) is not bundled: download it with the button below — nothing downloads automatically, and no line is presented as neural-model output until the model really runs on this device.";

export interface NmtModelStatus {
  id: NmtModelId;
  state: NmtModelState;
  downloadedBytes: number;
  downloadedAt: string | null;
  error: string;
}

const CACHE_NAME = "cantonese-hy-mt-q4-v1";
const IDB_NAME = "cantonese-nmt";
const IDB_STORE = "models";

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(IDB_STORE)) {
        req.result.createObjectStore(IDB_STORE, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbGet(id: string): Promise<NmtModelStatus | null> {
  try {
    const db = await idb();
    return await new Promise((resolve) => {
      const tx = db.transaction(IDB_STORE, "readonly");
      const req = tx.objectStore(IDB_STORE).get(id);
      req.onsuccess = () => resolve((req.result as NmtModelStatus) || null);
      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

async function idbPut(status: NmtModelStatus): Promise<void> {
  try {
    const db = await idb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).put(status);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    /* metadata is best-effort; the cache itself is the truth */
  }
}

async function idbDelete(id: string): Promise<void> {
  try {
    const db = await idb();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(IDB_STORE, "readwrite");
      tx.objectStore(IDB_STORE).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    /* ignore */
  }
}

export function modelFileUrl(repo: string, file: string): string {
  return `https://huggingface.co/${repo}/resolve/main/${file}`;
}

export async function nmtModelStatuses(): Promise<NmtModelStatus[]> {
  const out: NmtModelStatus[] = [];
  for (const model of nmtModels()) {
    if (model.id === "tokenizer") {
      const main = out.find((s) => s.id === "hyMt");
      out.push({
        id: "tokenizer",
        state: main?.state === "installed" ? "installed" : "not_installed",
        downloadedBytes: 0,
        downloadedAt: main?.downloadedAt || null,
        error: "",
      });
      continue;
    }
    const saved = await idbGet(model.id);
    // The cache is the truth: an "installed" record whose
    // weights were evicted by the browser is not installed.
    if (saved?.state === "installed" && model.repo) {
      try {
        const cache = await caches.open(CACHE_NAME);
        const weights = await cache.match(
          modelFileUrl(model.repo, "onnx/model_q4.onnx_data"),
        );
        if (!weights) {
          out.push({
            id: model.id, state: "not_installed", downloadedBytes: 0,
            downloadedAt: null,
            error: "cached weights were evicted by the browser — download again",
          });
          continue;
        }
      } catch {
        /* cache unreadable: keep the saved record */
      }
    }
    out.push(
      saved && saved.state !== "downloading"
        ? saved
        : { id: model.id, state: "not_installed", downloadedBytes: 0, downloadedAt: null, error: "" },
    );
  }
  return out;
}

/** Click-triggered download into the Cache API. Resumable:
 *  files already cached are skipped, so a second click after
 *  an interruption only fetches what is missing. Progress is
 *  reported as downloaded/total bytes. The 1.4 GB weights file
 *  is streamed into the cache response without holding a
 *  second copy when the browser allows it. */
export async function downloadNmtModel(
  model: NmtModelInfo,
  onProgress: (downloaded: number, total: number) => void,
): Promise<NmtModelStatus> {
  if (!model.repo) {
    return { id: model.id, state: "unavailable", downloadedBytes: 0, downloadedAt: null, error: model.note };
  }
  // Ask the browser to keep the cache (best effort).
  try {
    await navigator.storage?.persist?.();
  } catch {
    /* ignore */
  }
  const cache = await caches.open(CACHE_NAME);
  let downloaded = 0;
  try {
    for (const file of model.files) {
      const url = modelFileUrl(model.repo, file);
      const cached = await cache.match(url);
      if (cached) {
        downloaded += (await cached.clone().blob()).size;
        onProgress(downloaded, model.approxBytes);
        continue;
      }
      const response = await fetch(url);
      if (!response.ok) throw new Error(`${file}: HTTP ${response.status}`);
      const reader = response.body?.getReader();
      if (!reader) {
        const blob = await response.blob();
        downloaded += blob.size;
        await cache.put(url, new Response(blob));
        onProgress(downloaded, model.approxBytes);
        continue;
      }
      const chunks: Uint8Array[] = [];
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          chunks.push(value);
          downloaded += value.byteLength;
          onProgress(downloaded, model.approxBytes);
        }
      }
      await cache.put(url, new Response(new Blob(chunks as BlobPart[])));
    }
    const status: NmtModelStatus = {
      id: model.id, state: "installed", downloadedBytes: downloaded,
      downloadedAt: new Date().toISOString(), error: "",
    };
    await idbPut(status);
    return status;
  } catch (error) {
    const status: NmtModelStatus = {
      id: model.id, state: "error", downloadedBytes: downloaded,
      downloadedAt: null,
      error: error instanceof Error ? error.message : String(error),
    };
    await idbPut(status);
    return status;
  }
}

export async function deleteNmtModel(model: NmtModelInfo): Promise<void> {
  stopNmtWorker();
  if (model.repo) {
    const cache = await caches.open(CACHE_NAME);
    for (const file of model.files) {
      await cache.delete(modelFileUrl(model.repo, file));
    }
  }
  await idbDelete(model.id);
}

export function webGpuAvailable(): boolean {
  return typeof navigator !== "undefined" && "gpu" in navigator;
}

export interface NmtTranslation {
  translation: string;
  model: string;
  /** Mean log-probability per generated token. */
  confidence: number;
  elapsedMs: number;
  downloadedBytes: number;
  device: "webgpu" | "wasm";
  /** Why WebGPU was not used (no navigator.gpu / no adapter /
   *  session failure), when the line ran on WASM. */
  deviceErrors?: string[];
}

export interface NmtAttempt {
  result: NmtTranslation | null;
  /** Why NMT did not produce the line (not_installed /
   *  timeout / worker error), for visible provenance. */
  error: string;
}

/** Race a promise against the per-line timeout. */
export function withNmtTimeout<T>(
  promise: Promise<T>,
  timeoutMs: number,
): Promise<T | null> {
  return Promise.race([
    promise,
    new Promise<null>((resolve) => setTimeout(() => resolve(null), timeoutMs)),
  ]);
}

/** Confidence gate: below the admin threshold the NMT output
 *  is rejected and the line becomes [LOW_CONFIDENCE] with the
 *  source text — never a silent degraded output. */
export function nmtConfidenceAccepted(
  confidence: number,
  threshold: number,
): boolean {
  return Number.isFinite(confidence) && confidence >= threshold;
}

let worker: Worker | null = null;
let workerSeq = 0;
const workerPending = new Map<
  number,
  { resolve: (r: NmtAttempt) => void }
>();

export function stopNmtWorker(): void {
  if (worker) {
    worker.terminate();
    worker = null;
  }
  for (const pending of workerPending.values()) {
    pending.resolve({ result: null, error: "worker_stopped" });
  }
  workerPending.clear();
}

function ensureWorker(): Worker {
  if (worker) return worker;
  const created = new Worker(blobModuleUrl(workerSource), {
    type: "module",
  });
  created.onmessage = (event: MessageEvent) => {
    const msg = event.data || {};
    if (msg.type !== "result") return;
    const pending = workerPending.get(msg.id);
    if (!pending) return;
    workerPending.delete(msg.id);
    pending.resolve(
      msg.ok
        ? { result: msg.result as NmtTranslation, error: "" }
        : { result: null, error: String(msg.error || "worker_error") },
    );
  };
  created.onerror = (event) => {
    // Worker init/runtime failure: reject every pending line
    // with the real error so the caller falls back visibly
    // to the improved rules instead of hanging or crashing.
    const error = "worker_error: " + (event.message || "failed to start");
    if (worker === created) worker = null;
    try { created.terminate(); } catch { /* already dead */ }
    for (const pending of workerPending.values()) {
      pending.resolve({ result: null, error });
    }
    workerPending.clear();
  };
  worker = created;
  return created;
}

/** Inference entry point. Returns result=null (with the
 *  reason) whenever the model is not downloaded on this
 *  device, the worker errors, or the line exceeds the
 *  per-line timeout — on timeout the worker is terminated so
 *  inference really stops, and the caller falls back visibly
 *  to [IMPROVED_RULES] for that line. */
export async function translateWithNmt(
  source: string,
  target: "en" | "fr" | "zh",
  opts: { timeoutMs: number; confidenceThreshold: number },
): Promise<NmtAttempt> {
  const statuses = await nmtModelStatuses();
  const main = statuses.find((s) => s.id === "hyMt");
  if (!main || main.state !== "installed") {
    return { result: null, error: "not_installed" };
  }
  let wasmUrl: string;
  try {
    wasmUrl = await assembledWasmUrl();
  } catch (error) {
    return {
      result: null,
      error: "wasm_load_failed: " +
        (error instanceof Error ? error.message : String(error)),
    };
  }
  const id = ++workerSeq;
  const attempt = new Promise<NmtAttempt>((resolve) => {
    workerPending.set(id, { resolve });
    try {
      ensureWorker().postMessage({
        type: "translate",
        id,
        source,
        target,
        modelLabel: NMT_MODEL_LABEL,
        cacheName: CACHE_NAME,
        files: {
          tokenizer: modelFileUrl(NMT_MODEL_REPO, "tokenizer.json"),
          tokenizerConfig: modelFileUrl(NMT_MODEL_REPO, "tokenizer_config.json"),
          model: modelFileUrl(NMT_MODEL_REPO, "onnx/model_q4.onnx"),
          externalData: modelFileUrl(NMT_MODEL_REPO, "onnx/model_q4.onnx_data"),
        },
        ortUrl: blobModuleUrl(ortSource),
        tokenizerUrl: blobModuleUrl(tokenizerSource),
        wasmUrl,
        mjsUrl: blobModuleUrl(wasmMjsSource),
      });
    } catch (error) {
      workerPending.delete(id);
      resolve({
        result: null,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  });
  const raced = await withNmtTimeout(attempt, opts.timeoutMs);
  if (raced === null) {
    // Visible fallback: kill the worker so the line really
    // stops consuming the device, then report the timeout.
    stopNmtWorker();
    return { result: null, error: `timeout_${opts.timeoutMs}ms` };
  }
  return raced;
}

export function formatBytes(bytes: number): string {
  if (!bytes) return "0 MB";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
