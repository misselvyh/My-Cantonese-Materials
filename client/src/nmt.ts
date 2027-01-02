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
// phones and the shared link never execute them. The 28.7 MB
// asyncify .wasm exceeds the 25 MiB (26,214,400 B) publishable-file
// limit, so it ships split into three <10 MB parts (byte-identical
// when concatenated, sha256 ca319e95…2944ec) and is reassembled
// into a Blob URL on this device only when inference first runs.
// No .onnx model weights are bundled: HY-MT1.5 downloads on click.
//
// Backend assets (root cause of Lam's 2027-01-02 diagnostic,
// 5/5 lines LOW_CONFIDENCE, "webgpuInit is not a function"):
// onnxruntime-web 1.31.1's WebGPU build
// (ort.webgpu.bundle.min.mjs) embeds the ASYNCIFY wasm factory
// and expects ort-wasm-simd-threaded.asyncify.wasm. The app
// shipped the JSEP .wasm/.mjs instead and forced them through
// wasmPaths, so the factory that ran had no webgpuInit and the
// WebGPU backend never initialised — model, tokenizer and GPU
// adapter were all fine. Only the .wasm path is overridden now;
// the bundle's embedded asyncify factory (which defines
// webgpuInit) must not be replaced by an external .mjs.
import { isNmtBackendInitFailure } from "./nmt-diagnostics";
import workerSource from "./nmt-worker.js" with { type: "text" };
import ortSource from "../../node_modules/onnxruntime-web/dist/ort.webgpu.bundle.min.mjs" with { type: "text" };
import tokenizerSource from "../../node_modules/@huggingface/tokenizers/dist/tokenizers.min.mjs" with { type: "text" };
import wasmPart0 from "./assets/nmt/ort-wasm-asyncify-0.bin" with { type: "file" };
import wasmPart1 from "./assets/nmt/ort-wasm-asyncify-1.bin" with { type: "file" };
import wasmPart2 from "./assets/nmt/ort-wasm-asyncify-2.bin" with { type: "file" };

const wasmPartUrls = [wasmPart0, wasmPart1, wasmPart2] as unknown as string[];
let wasmBlobUrlPromise: Promise<string> | null = null;

/** Reassemble the split asyncify .wasm (see header) into one Blob URL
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

/* One Blob URL per runtime source, reused for every line:
 * creating a fresh copy of the multi-MB ORT/tokenizer sources
 * per line (and never revoking it) kept piling copies into the
 * blob store during a 5-line diagnostic on a phone. */
const blobModuleUrls = new Map<string, string>();
function blobModuleUrl(source: unknown): string {
  const text = source as unknown as string;
  const cached = blobModuleUrls.get(text);
  if (cached) return cached;
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/javascript" }),
  );
  blobModuleUrls.set(text, url);
  return url;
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
      note: "Single model for Cantonese → English / French / Traditional Chinese. Desktop-first: ≈1.4 GB, downloaded only on click, cached on this device only. WebGPU when available, WASM otherwise; load and generation have separate deadlines, then improved rules.",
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
  /** Model files absent from the Cache API on this device,
   *  read at load — the "installed" state is computed from
   *  the real cache, never from static text or IndexedDB
   *  metadata alone (Lam, 2027-01-01). */
  missingFiles: string[];
}

export const TOKENIZER_FILES = ["tokenizer.json", "tokenizer_config.json"];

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

let statusCache: Promise<NmtModelStatus[]> | null = null;

export function invalidateNmtStatusCache(): void {
  statusCache = null;
}

async function readModelStatuses(): Promise<NmtModelStatus[]> {
  const saved = await idbGet("hyMt");
  let cache: Cache | null = null;
  let cacheError = "";
  try {
    cache = await caches.open(CACHE_NAME);
  } catch (error) {
    cacheError =
      "Cache API unavailable on this device: " +
      (error instanceof Error ? error.message : String(error));
  }
  const present = new Map<string, number>();
  const missing: string[] = [];
  if (cache) {
    for (const file of MODEL_FILES) {
      const hit = await cache.match(modelFileUrl(NMT_MODEL_REPO, file));
      if (!hit) {
        missing.push(file);
        continue;
      }
      const len = Number(hit.headers.get("content-length") || 0);
      present.set(file, Number.isFinite(len) && len > 0 ? len : -1);
    }
  } else {
    missing.push(...MODEL_FILES);
  }
  const tokenizerMissing = TOKENIZER_FILES.filter((f) => missing.includes(f));
  const modelMissing = missing.filter((f) => !TOKENIZER_FILES.includes(f));
  const installed = !!cache && missing.length === 0;
  let downloadedBytes = saved?.downloadedBytes || 0;
  if (installed && !downloadedBytes && cache) {
    // Cache complete but no IndexedDB record (cleared metadata,
    // earlier silent idb failure): measure the real cached
    // files and repair the record, instead of reporting
    // "not installed" over a complete 1.4 GB cache.
    /* Content-Length headers only: materialising the 1.4 GB
       external-data file as a Blob just to measure it (the old
       code) is exactly the kind of peak that kills a phone tab.
       A file without a length header stays unmeasured (0). */
    for (const file of MODEL_FILES) {
      const known = present.get(file) || 0;
      if (known > 0) downloadedBytes += known;
    }
  }
  const main: NmtModelStatus = {
    id: "hyMt",
    state: !cache ? "unavailable" : installed ? "installed" : "not_installed",
    downloadedBytes: installed ? downloadedBytes : 0,
    downloadedAt: installed ? saved?.downloadedAt || null : null,
    error: cacheError
      ? cacheError
      : missing.length && missing.length < MODEL_FILES.length
        ? "missing from cache: " + missing.join(", ") +
          " — download again to complete the model"
        : saved?.state === "error"
          ? saved.error
          : "",
    missingFiles: modelMissing,
  };
  if (installed && saved?.state !== "installed") {
    await idbPut(main);
  }
  const tokenizer: NmtModelStatus = {
    id: "tokenizer",
    state: !cache
      ? "unavailable"
      : tokenizerMissing.length === 0
        ? "installed"
        : "not_installed",
    downloadedBytes: 0,
    downloadedAt: main.downloadedAt,
    error: tokenizerMissing.length
      ? "missing from cache: " + tokenizerMissing.join(", ")
      : "",
    missingFiles: tokenizerMissing,
  };
  return [main, tokenizer];
}

/** Real installed state, read from the Cache API (all model
 *  files + tokenizer files checked individually). Cached in
 *  memory after the first read so per-line translation does
 *  not re-scan the cache; pass fresh=true from Admin →
 *  Packages so the panel always shows the state read at load.
 *  Download/delete invalidate the cache. */
export function nmtModelStatuses(
  opts: { fresh?: boolean } = {},
): Promise<NmtModelStatus[]> {
  if (opts.fresh || !statusCache) {
    statusCache = readModelStatuses().catch((error) => {
      statusCache = null;
      throw error;
    });
  }
  return statusCache;
}

/** Per-file download progress detail (Admin shows the current
 *  file, not just a global byte count). */
export interface NmtDownloadProgress {
  file: string;
  fileDownloaded: number;
  /** Content-Length of the current file when known (0 = unknown). */
  fileTotal: number;
  attempt: number;
  /** "proxy" = same-origin /api/nmt-model/ (Cloudflare Worker),
   *  "direct" = huggingface.co from the browser. */
  source: "proxy" | "direct" | "cache";
}

/** Same-origin proxy URL served by the Cloudflare Worker
 *  (cloudflare/worker/nmt-proxy.ts). On surfaces without that
 *  route (inside Muse) it answers 404/HTML and the download
 *  falls back to the direct Hugging Face URL. */
export function nmtProxyUrl(file: string, origin?: string): string {
  const base =
    origin ??
    (typeof location !== "undefined" ? location.origin : "");
  return `${base}/api/nmt-model/${file}`;
}

function describeFetchError(error: unknown): string {
  if (error instanceof Error)
    return error.name && error.name !== "Error"
      ? `${error.name}: ${error.message}`
      : error.message;
  return String(error);
}

export interface NmtFetchDeps {
  fetchFn?: (url: string, init?: RequestInit) => Promise<Response>;
  sleep?: (ms: number) => Promise<void>;
  origin?: string;
  maxAttempts?: number;
}

/** Download one model file as a Blob.
 *
 *  Why (Lam, 2027-01-01): on the deployed Cloudflare copy the
 *  browser-side fetch to huggingface.co died with an opaque
 *  "Failed to fetch" on the first file, so nothing was cached.
 *  The six URLs exist and send CORS headers, and the Worker
 *  served no CSP — the failure is in the device/browser path
 *  (redirect chain to the Xet CDN, mobile filtering, iframe
 *  CSP elsewhere). So: try the same-origin Worker proxy first
 *  (it streams from Hugging Face server-side), fall back to
 *  the direct URL, retry each file up to 3 times resuming with
 *  a Range request from the bytes already received, and report
 *  the exact file + URL + HTTP status / error type on failure
 *  instead of a bare "Failed to fetch". */
export async function fetchModelFile(
  repo: string,
  file: string,
  onBytes: (fileDownloaded: number, detail: NmtDownloadProgress) => void,
  deps: NmtFetchDeps = {},
): Promise<Blob> {
  const fetchFn = deps.fetchFn ?? ((url, init) => fetch(url, init));
  const sleep =
    deps.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const maxAttempts = deps.maxAttempts ?? 3;
  const sources: { kind: "proxy" | "direct"; url: string }[] = [
    { kind: "proxy", url: nmtProxyUrl(file, deps.origin) },
    { kind: "direct", url: modelFileUrl(repo, file) },
  ];
  const failures: string[] = [];
  for (const source of sources) {
    const chunks: Uint8Array[] = [];
    let received = 0;
    let fileTotal = 0;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const headers: Record<string, string> = {};
        if (received > 0) headers.range = `bytes=${received}-`;
        const response = await fetchFn(source.url, { headers });
        const contentType = response.headers.get("content-type") || "";
        if (
          source.kind === "proxy" &&
          (!response.ok || contentType.includes("text/html"))
        ) {
          // No proxy route on this surface (Muse) or the Worker
          // could not reach upstream: record and try direct.
          let detail = `HTTP ${response.status}`;
          try {
            const body = (await response.clone().json()) as {
              error?: string;
            };
            if (body.error) detail += ` (${body.error})`;
          } catch {
            /* HTML error page: status is detail enough */
          }
          failures.push(`${source.kind} ${source.url} → ${detail}`);
          break;
        }
        if (!response.ok && response.status !== 206)
          throw new Error(`HTTP ${response.status}`);
        if (received > 0 && response.status === 200) {
          // Server ignored the Range request: restart this file
          // rather than appending a duplicate prefix.
          chunks.length = 0;
          received = 0;
        }
        const rangeTotal = /\/(\d+)\s*$/.exec(
          response.headers.get("content-range") || "",
        );
        const length = Number(response.headers.get("content-length") || 0);
        fileTotal = rangeTotal
          ? Number(rangeTotal[1])
          : length > 0
            ? received + length
            : fileTotal;
        const reader = response.body?.getReader();
        if (!reader) {
          const blob = await response.blob();
          if (received === 0) {
            onBytes(blob.size, {
              file, fileDownloaded: blob.size, fileTotal: blob.size,
              attempt, source: source.kind,
            });
            return blob;
          }
          chunks.push(new Uint8Array(await blob.arrayBuffer()));
          received += blob.size;
        } else {
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              received += value.byteLength;
              onBytes(received, {
                file, fileDownloaded: received, fileTotal,
                attempt, source: source.kind,
              });
            }
          }
        }
        if (fileTotal > 0 && received < fileTotal)
          throw new Error(
            `connection closed at ${received}/${fileTotal} bytes`,
          );
        return new Blob(chunks as BlobPart[]);
      } catch (error) {
        failures.push(
          `${source.kind} ${source.url} → ${describeFetchError(error)}` +
            ` (attempt ${attempt}/${maxAttempts}` +
            (received ? `, ${received} bytes received, resuming` : "") +
            ")",
        );
        if (attempt < maxAttempts) await sleep(1000 * attempt);
      }
    }
  }
  throw new Error(`${file}: download failed — ${failures.join("; ")}`);
}

/** Click-triggered download into the Cache API. Resumable:
 *  files already cached are skipped, so a second click after
 *  an interruption only fetches what is missing; within a file,
 *  retries resume by Range (see fetchModelFile). Bytes are
 *  stored under the canonical Hugging Face URL whichever source
 *  served them, so the inference worker is unchanged. Progress
 *  is reported as downloaded/total bytes plus per-file detail. */
export async function downloadNmtModel(
  model: NmtModelInfo,
  onProgress: (
    downloaded: number,
    total: number,
    detail?: NmtDownloadProgress,
  ) => void,
): Promise<NmtModelStatus> {
  if (!model.repo) {
    return { id: model.id, state: "unavailable", downloadedBytes: 0, downloadedAt: null, error: model.note, missingFiles: [] };
  }
  loadFailure = null;
  backendFailure = null;
  invalidateNmtStatusCache();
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
        /* Header only — never materialise a cached 1.4 GB file
           as a Blob just to measure it on a phone. */
        const size = Number(cached.headers.get("content-length") || 0) || 0;
        downloaded += size;
        onProgress(downloaded, model.approxBytes, {
          file, fileDownloaded: size, fileTotal: size,
          attempt: 0, source: "cache",
        });
        continue;
      }
      const base = downloaded;
      const blob = await fetchModelFile(model.repo, file, (n, detail) =>
        onProgress(base + n, model.approxBytes, detail),
      );
      try {
        await cache.put(url, new Response(blob));
      } catch (error) {
        throw new Error(
          `${file}: downloaded ${blob.size} bytes but storing in the ` +
            `cache failed (${describeFetchError(error)}). ` +
            "Free space on this device or allow site storage, then retry.",
        );
      }
      downloaded = base + blob.size;
      onProgress(downloaded, model.approxBytes, {
        file, fileDownloaded: blob.size, fileTotal: blob.size,
        attempt: 0, source: "cache",
      });
    }
    const status: NmtModelStatus = {
      id: model.id, state: "installed", downloadedBytes: downloaded,
      downloadedAt: new Date().toISOString(), error: "", missingFiles: [],
    };
    await idbPut(status);
    return status;
  } catch (error) {
    const status: NmtModelStatus = {
      id: model.id, state: "error", downloadedBytes: downloaded,
      downloadedAt: null,
      error: error instanceof Error ? error.message : String(error),
      missingFiles: [],
    };
    await idbPut(status);
    return status;
  }
}

export async function deleteNmtModel(model: NmtModelInfo): Promise<void> {
  stopNmtWorker();
  loadFailure = null;
  backendFailure = null;
  backendFailure = null;
  invalidateNmtStatusCache();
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
  /** Admin backend choice that produced this line. */
  backend?: NmtBackendChoice;
  /** WebGPU device features actually requested (subgroups
   *  deliberately excluded — see nmt-worker.js). */
  webgpuFeatures?: string[];
  /** Why WebGPU was not used (no navigator.gpu / no adapter /
   *  session failure), when the line ran on WASM. */
  deviceErrors?: string[];
  /** Time spent loading runtime/session for this line (0 warm). */
  loadMs?: number;
  /** Time from generation start to the first token. */
  firstTokenMs?: number;
}

export interface NmtTimeouts {
  /** Worker start + runtime import + reading the cached
   *  weights + ONNX session creation. Once per session. */
  loadMs: number;
  /** Generation start → first token (warm runtime only; the
   *  cold first generation also compiles shaders, so it is
   *  bounded by the total deadline instead). */
  firstTokenMs: number;
  /** Whole generation, once the first token is out. */
  totalMs: number;
}

/** Deadline policy (Lam, 2027-01-01): load is separate (the
 *  old single 10 s covered the 1.4 GB session load, so NMT
 *  could never start); on WebGPU the first token must come
 *  within 2 s once warm, then generation may run to 60 s;
 *  on WASM the admin timeout bounds the first token. */
export type NmtBackendChoice = "auto" | "webgpu" | "wasm";

export function nmtTimeouts(
  timeoutMs: number,
  webgpu: boolean,
  backend: NmtBackendChoice = "auto",
): NmtTimeouts {
  const admin = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : 10000;
  if (backend === "wasm") {
    /* Explicit CPU fallback (admin choice): a 1.8B q4 model on
       single-thread WASM prefills/decodes far slower than
       WebGPU. Bounded and honest instead of a fake 60 s cap
       that could never produce a line: first token up to
       120 s, whole line up to 300 s, one line at a time. */
    return {
      loadMs: 300000,
      firstTokenMs: Math.max(120000, admin),
      totalMs: Math.max(300000, admin),
    };
  }
  return {
    loadMs: 180000,
    firstTokenMs: webgpu ? 2000 : Math.max(2000, admin),
    totalMs: Math.max(60000, admin),
  };
}

export interface NmtAttempt {
  result: NmtTranslation | null;
  /** Why NMT did not produce the line, exact and unmasked:
   *  not_installed / tokenizer_not_installed: <files> /
   *  timeout_load_<ms>ms / timeout_first_token_<ms>ms /
   *  timeout_total_<ms>ms / load_failed: <message> /
   *  exception message. Classified by classifyNmtSkipReason. */
  error: string;
  /** Full stack when the worker threw (admin trace only). */
  stack?: string;
  loadMs: number | null;
  firstTokenMs: number | null;
  device: string | null;
  timeouts: NmtTimeouts;
  elapsedMs: number;
}

/** Race a promise against a deadline (kept for callers/tests). */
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
 *  is rejected and the line becomes [LOW_CONFIDENCE] — never
 *  a silent degraded output. The threshold applies to the
 *  NMT mean log-prob/token, not to the rules score. */
export function nmtConfidenceAccepted(
  confidence: number,
  threshold: number,
): boolean {
  return Number.isFinite(confidence) && confidence >= threshold;
}

let worker: Worker | null = null;
let workerSeq = 0;
/** A hard load failure (session creation threw) is remembered
 *  for this page session: following lines report the same
 *  exact error immediately instead of each retrying a 1.4 GB
 *  load. Cleared by download/delete. */
let loadFailure: string | null = null;
/** A backend that failed at run time (MatMulNBits pipeline
 *  creation on Adreno/Vulkan, Lam 2027-01-02) is remembered
 *  for this page session too: following lines report the same
 *  exact error immediately instead of reloading the 1.4 GB
 *  session per line. Cleared by an explicit admin retry,
 *  a backend-choice change, download or delete. */
let backendFailure: string | null = null;

interface PendingLine {
  onProgress: (msg: Record<string, unknown>) => void;
  onResult: (msg: Record<string, unknown>) => void;
}
const workerPending = new Map<number, PendingLine>();
/** Lines cancelled on a generation timeout, awaiting the
 *  worker's acknowledgement; no ack within the grace period
 *  means the worker is stuck and gets terminated. */
const awaitingCancelAck = new Set<number>();

/** Forget a remembered load failure. Automatic lines keep
 *  reporting the cached backend error instead of retrying a
 *  1.4 GB load per line, but an explicit admin action (running
 *  the diagnostic again, after a fix or freeing memory) must be
 *  allowed one fresh attempt in a fresh worker. */
export function resetNmtLoadFailure(): void {
  loadFailure = null;
  backendFailure = null;
}

export function stopNmtWorker(): void {
  if (worker) {
    worker.terminate();
    worker = null;
  }
  for (const pending of workerPending.values()) {
    pending.onResult({ ok: false, error: "worker_stopped" });
  }
  workerPending.clear();
  awaitingCancelAck.clear();
}

function ensureWorker(): Worker {
  if (worker) return worker;
  const created = new Worker(blobModuleUrl(workerSource), {
    type: "module",
  });
  created.onmessage = (event: MessageEvent) => {
    const msg = (event.data || {}) as Record<string, unknown>;
    if (msg.type === "cancelled") {
      awaitingCancelAck.delete(Number(msg.id));
      return;
    }
    const pending = workerPending.get(Number(msg.id));
    if (!pending) return;
    if (msg.type === "progress") pending.onProgress(msg);
    else if (msg.type === "result") pending.onResult(msg);
  };
  created.onerror = (event) => {
    // Worker init/runtime failure: fail every pending line
    // with the real error so the caller falls back visibly
    // to the improved rules instead of hanging or crashing.
    const error = "worker_error: " + (event.message || "failed to start");
    if (worker === created) worker = null;
    try { created.terminate(); } catch { /* already dead */ }
    for (const pending of workerPending.values()) {
      pending.onResult({ ok: false, error });
    }
    workerPending.clear();
    awaitingCancelAck.clear();
  };
  worker = created;
  return created;
}

/** Inference entry point. No network: model files come only
 *  from the Cache API entry the admin downloaded. Returns
 *  result=null with the exact reason whenever the model or
 *  tokenizer is not in cache, loading/generation exceeds its
 *  deadline, or the worker throws — the caller falls back
 *  visibly to [IMPROVED_RULES] and records the trace. A
 *  generation timeout cancels only that line (the loaded
 *  session stays warm); only a load timeout or a worker
 *  that ignores cancellation terminates the worker. */
export interface NmtTranslateOpts {
  timeoutMs: number;
  confidenceThreshold: number;
  /** Bound generation (diagnostic: 96 — excerpt lines are short;
   *  the 256 default only grows the KV cache on a phone). */
  maxNewTokens?: number;
  /** Mobile guardrail: refuse the WASM path instead of loading
   *  1.4 GB of weights into the WASM heap when no WebGPU adapter
   *  is really available (the tab-crash path). */
  requireWebGpu?: boolean;
  /** Admin backend choice; "wasm" is the explicit CPU fallback
   *  (allowed on constrained devices, bounded + one line at a
   *  time), "webgpu" never falls back, "auto" = WebGPU safe
   *  device then WASM only when not constrained. */
  backend?: NmtBackendChoice;
}

/* Strictly one line at a time, whatever the caller does: two
 * overlapping generations would double the KV/logits footprint
 * next to the 1.4 GB session. */
let nmtQueue: Promise<unknown> = Promise.resolve();
export function translateWithNmt(
  source: string,
  target: "en" | "fr" | "zh",
  opts: NmtTranslateOpts,
): Promise<NmtAttempt> {
  const run = nmtQueue.then(
    () => translateWithNmtOnce(source, target, opts),
    () => translateWithNmtOnce(source, target, opts),
  );
  nmtQueue = run.catch(() => undefined);
  return run;
}

async function translateWithNmtOnce(
  source: string,
  target: "en" | "fr" | "zh",
  opts: NmtTranslateOpts,
): Promise<NmtAttempt> {
  const startedAt = Date.now();
  const backend: NmtBackendChoice =
    opts.backend === "webgpu" || opts.backend === "wasm"
      ? opts.backend
      : "auto";
  const timeouts = nmtTimeouts(opts.timeoutMs, webGpuAvailable(), backend);
  const fail = (
    error: string,
    extra: Partial<NmtAttempt> = {},
  ): NmtAttempt => ({
    result: null,
    error,
    loadMs: null,
    firstTokenMs: null,
    device: null,
    timeouts,
    elapsedMs: Date.now() - startedAt,
    ...extra,
  });
  const statuses = await nmtModelStatuses();
  const main = statuses.find((s) => s.id === "hyMt");
  const tokenizer = statuses.find((s) => s.id === "tokenizer");
  if (!main || main.state !== "installed") {
    return fail(
      main && main.missingFiles.length
        ? "model_not_installed: missing from cache: " +
            main.missingFiles.join(", ")
        : "not_installed",
    );
  }
  if (!tokenizer || tokenizer.state !== "installed") {
    return fail(
      "tokenizer_not_installed: missing from cache: " +
        (tokenizer?.missingFiles.join(", ") || "tokenizer.json"),
    );
  }
  if (loadFailure) return fail(loadFailure);
  if (backendFailure) return fail(backendFailure);
  let wasmUrl: string;
  try {
    const assembled = await withNmtTimeout(assembledWasmUrl(), 60000);
    if (assembled === null) return fail("timeout_load_wasm_60000ms");
    wasmUrl = assembled;
  } catch (error) {
    return fail(
      "wasm_load_failed: " +
        (error instanceof Error ? error.message : String(error)),
      { stack: error instanceof Error ? error.stack : undefined },
    );
  }

  const id = ++workerSeq;
  return await new Promise<NmtAttempt>((resolve) => {
    let settled = false;
    let loadMs: number | null = null;
    let firstTokenMs: number | null = null;
    let device: string | null = null;
    let generationStartedAt = 0;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (fn: () => void, ms: number) => {
      timers.push(setTimeout(fn, ms));
    };
    const settle = (attempt: NmtAttempt) => {
      if (settled) return;
      settled = true;
      for (const timer of timers) clearTimeout(timer);
      workerPending.delete(id);
      resolve(attempt);
    };
    const cancelLine = (error: string) => {
      // Ask the worker to abandon this line between tokens;
      // if it does not answer within the grace period it is
      // stuck inside a single step and gets terminated (the
      // next line reloads, under the load deadline).
      awaitingCancelAck.add(id);
      try {
        worker?.postMessage({ type: "cancel", id });
      } catch {
        awaitingCancelAck.delete(id);
      }
      settle(fail(error, { loadMs, firstTokenMs, device }));
      // Not in `timers`: settle() cleared those. If the worker
      // never answers the cancellation, terminate it so the
      // next line starts from a clean worker.
      setTimeout(() => {
        if (awaitingCancelAck.has(id) && worker) stopNmtWorker();
      }, 5000);
    };

    workerPending.set(id, {
      onProgress: (msg) => {
        if (msg.phase === "ready") {
          loadMs = Number(msg.loadMs || 0);
          device = String(msg.device || "") || null;
          generationStartedAt = Date.now();
          const warm = msg.warm === true;
          if (warm) {
            later(() => {
              if (firstTokenMs === null)
                cancelLine(`timeout_first_token_${timeouts.firstTokenMs}ms`);
            }, timeouts.firstTokenMs);
          }
          later(
            () => cancelLine(`timeout_total_${timeouts.totalMs}ms`),
            timeouts.totalMs,
          );
        } else if (msg.phase === "first_token") {
          firstTokenMs = generationStartedAt
            ? Date.now() - generationStartedAt
            : Number(msg.firstTokenMs || 0);
        }
      },
      onResult: (msg) => {
        if (settled) return; // late answer after a timeout
        if (msg.ok) {
          const result = msg.result as NmtTranslation;
          settle({
            result: {
              ...result,
              loadMs: loadMs ?? result.loadMs ?? 0,
              firstTokenMs: firstTokenMs ?? result.firstTokenMs,
            },
            error: "",
            loadMs,
            firstTokenMs,
            device: result.device || device,
            timeouts,
            elapsedMs: Date.now() - startedAt,
          });
        } else {
          const error = String(msg.error || "worker_error");
          if (error.startsWith("load_failed:")) loadFailure = error;
          else if (isNmtBackendInitFailure(error)) {
            /* Same backend, same device: do not reload the
               session for the next line. Free the GPU session
               now; the exact error is reported from memory
               until an explicit admin retry / backend change. */
            backendFailure = error;
            setTimeout(() => stopNmtWorker(), 0);
          }
          settle(
            fail(error, {
              stack: typeof msg.stack === "string" ? msg.stack : undefined,
              loadMs,
              firstTokenMs,
              device,
            }),
          );
        }
      },
    });

    // Load deadline: from posting until the worker reports
    // the session ready (progress "ready" arms the generation
    // deadlines above; this timer only fires while loading).
    later(() => {
      if (loadMs === null && !settled) {
        settle(
          fail(`timeout_load_${timeouts.loadMs}ms`, {
            loadMs: null,
            firstTokenMs,
            device,
          }),
        );
        stopNmtWorker();
      }
    }, timeouts.loadMs);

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
        maxNewTokens: opts.maxNewTokens || 0,
        requireWebGpu: !!opts.requireWebGpu,
        backend,
        ortUrl: blobModuleUrl(ortSource),
        tokenizerUrl: blobModuleUrl(tokenizerSource),
        wasmUrl,
        // No mjs override on purpose: the WebGPU bundle embeds its
        // asyncify factory; overriding it with an external .mjs
        // is what broke webgpuInit (see header).
      });
    } catch (error) {
      settle(
        fail(error instanceof Error ? error.message : String(error), {
          stack: error instanceof Error ? error.stack : undefined,
        }),
      );
    }
  });
}

export function formatBytes(bytes: number): string {
  if (!bytes) return "0 MB";
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}
