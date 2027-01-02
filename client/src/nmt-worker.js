/* HY-MT1.5-1.8B-ONNX (q4) inference worker.
 *
 * Plain JS on purpose: this file is emitted as a static asset
 * (imported with { type: "file" } in nmt.ts) and run as a real
 * Web Worker, so inference never blocks the UI thread. The
 * Transformers.js package itself cannot be installed in this
 * artifact (its sharp dependency needs a detect-libc version
 * that conflicts with the reviewed package tree), so the
 * text-generation pipeline is implemented directly on the two
 * approved runtime packages, loaded lazily inside the worker
 * from same-origin asset URLs passed by the main thread:
 *   - onnxruntime-web 1.31.1 (WebGPU asyncify build, WASM fallback)
 *   - @huggingface/tokenizers 0.3.0 (tokenizer.json)
 * Model files come only from the Cache API entry the admin
 * explicitly downloaded (click in Admin → Packages); this
 * worker performs no network request of its own besides the
 * same-origin runtime assets. No model cached -> error, and
 * the caller falls back visibly. Nothing here fabricates an
 * [NMT] result: a translation is returned only after a real
 * greedy generation with mean log-probability confidence. */

const EOS_ID = 120020;
const LAYERS = 32;
const KV_HEADS = 4;
const HEAD_DIM = 128;
const MAX_NEW_TOKENS = 256;
const REPETITION_PENALTY = 1.05;

let runtime = null; // { ort, tokenizer, session, device, downloadedBytes }
/* Lines run one at a time (a single ONNX session); a cancel
 * message for the running line is honoured between tokens so
 * a generation timeout abandons that line only and the
 * loaded session stays warm for the next one (2027-01-01). */
let queue = Promise.resolve();
const cancelledIds = new Set();
const activeIds = new Set();

async function cachedBytes(cacheName, url) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(url);
  if (!hit) throw new Error("model file not in cache: " + url);
  return new Uint8Array(await hit.arrayBuffer());
}

async function cachedJson(cacheName, url) {
  const bytes = await cachedBytes(cacheName, url);
  return JSON.parse(new TextDecoder().decode(bytes));
}

/* WebGPU device without the "subgroups" feature.
 *
 * Lam's S23 Ultra (Adreno 740, Dawn over Vulkan) created the
 * WebGPU session fine, then failed at the first MatMulNBits
 * dispatch: "CreateComputePipelines failed with
 * VK_ERROR_UNKNOWN" (2027-01-02 light diagnostic, lines 2-3).
 * ORT 1.31.1's MatMulNBits wide-tile kernel uses subgroup
 * shuffles when the device exposes "subgroups", and Adreno
 * drivers are documented to reject/miscompile such shaders
 * (Chromium Adreno 7xx createComputePipeline VK_ERROR_UNKNOWN;
 * subgroupShuffle breakage on Adreno). ORT Web 1.31.1 has no
 * disableFeatures EP option, but it accepts a caller-provided
 * GPUDevice in the WebGPU EP options — so we request the
 * device ourselves, with every adapter feature EXCEPT
 * subgroups (and subgroup-size-control), and the adapter's
 * real limits, forcing ORT onto its non-subgroup MatMulNBits
 * kernel. The q4 model is fp32-activation, so shader-f16 is
 * kept only if the adapter offers it; nothing here changes
 * the model or its maths. */
async function createSafeWebGpuDevice() {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) return null;
  const requiredFeatures = [];
  for (const feature of adapter.features) {
    if (feature === "subgroups" || feature === "subgroup-size-control")
      continue;
    requiredFeatures.push(feature);
  }
  const limitNames = [
    "maxTextureDimension1D", "maxTextureDimension2D",
    "maxTextureDimension3D", "maxTextureArrayLayers",
    "maxBindGroups", "maxBindingsPerBindGroup",
    "maxDynamicUniformBuffersPerPipelineLayout",
    "maxDynamicStorageBuffersPerPipelineLayout",
    "maxSampledTexturesPerShaderStage",
    "maxSamplersPerShaderStage",
    "maxStorageBuffersPerShaderStage",
    "maxStorageTexturesPerShaderStage",
    "maxUniformBuffersPerShaderStage",
    "maxUniformBufferBindingSize",
    "maxStorageBufferBindingSize",
    "minUniformBufferOffsetAlignment",
    "minStorageBufferOffsetAlignment",
    "maxVertexBuffers", "maxBufferSize",
    "maxVertexAttributes", "maxVertexBufferArrayStride",
    "maxInterStageShaderVariables",
    "maxColorAttachments", "maxColorAttachmentBytesPerSample",
    "maxComputeWorkgroupStorageSize",
    "maxComputeInvocationsPerWorkgroup",
    "maxComputeWorkgroupSizeX", "maxComputeWorkgroupSizeY",
    "maxComputeWorkgroupSizeZ", "maxComputeWorkgroupsPerDimension",
  ];
  const requiredLimits = {};
  for (const name of limitNames) {
    const value = adapter.limits ? adapter.limits[name] : undefined;
    if (typeof value === "number" && value > 0)
      requiredLimits[name] = value;
  }
  const device = await adapter.requestDevice({
    requiredFeatures,
    requiredLimits,
  });
  return { adapter, device, requiredFeatures };
}

async function loadRuntime(msg) {
  if (runtime) return runtime;
  const [ort, tokenizers] = await Promise.all([
    import(msg.ortUrl),
    import(msg.tokenizerUrl),
  ]);
  /* Only the .wasm is overridden (the reassembled asyncify
     binary). No mjs override: ort.webgpu.bundle.min.mjs embeds
     its asyncify factory, the one that defines webgpuInit.
     Forcing the JSEP .mjs here was the 2027-01-02 root cause —
     that factory has no webgpuInit, so session creation failed
     with "no available backend found" on every line even with
     the model installed and a WebGPU adapter present. */
  ort.env.wasm.wasmPaths = { wasm: msg.wasmUrl };
  /* CPU WASM threads need SharedArrayBuffer (cross-origin
     isolation); without it ORT stays single-threaded. Cap at
     4 when available: more threads than that only add memory
     next to the 1.4 GB weights on a phone. */
  ort.env.wasm.numThreads =
    typeof crossOriginIsolated !== "undefined" && crossOriginIsolated
      ? Math.min(4, navigator.hardwareConcurrency || 1)
      : 1;
  /* Sequential loads, smallest first, the 1.4 GB external data
     LAST and only for the session creation: the old Promise.all
     held tokenizer JSON + graph + 1.4 GB weights in the JS heap
     at once, then ORT copied the weights again into GPU/WASM
     memory — the peak that killed the tab on Lam's S23 Ultra
     (2027-01-02). References are dropped right after the
     session exists so the JS copies can be collected. */
  let tokenizerJson = await cachedJson(msg.cacheName, msg.files.tokenizer);
  const tokenizerConfig = await cachedJson(
    msg.cacheName, msg.files.tokenizerConfig);
  const tokenizer = new tokenizers.Tokenizer(tokenizerJson, tokenizerConfig);
  tokenizerJson = null;
  let modelBytes = await cachedBytes(msg.cacheName, msg.files.model);
  let externalData = await cachedBytes(
    msg.cacheName, msg.files.externalData);
  const downloadedBytes = modelBytes.byteLength + externalData.byteLength;
  const backend = msg.backend === "webgpu" || msg.backend === "wasm"
    ? msg.backend : "auto";
  const options = (providers) => ({
    executionProviders: providers,
    externalData: [{ path: "model_q4.onnx_data", data: externalData }],
    /* Do not retain CPU arenas / memory patterns next to the
       weights on a phone; sequential execution (one line, one
       node stream) and basic graph optimisation only — the
       extended fusions are extra shader variants the Adreno
       driver does not need to compile. */
    enableCpuMemArena: false,
    enableMemPattern: false,
    executionMode: "sequential",
    graphOptimizationLevel: "basic",
  });
  let session = null;
  let device = "wasm";
  const errors = [];
  /* Backend selection (admin choice, 2027-01-02):
     - "wasm": explicit CPU fallback, even on a phone. Slow
       (single-thread without cross-origin isolation) and the
       1.4 GB weights live in the WASM heap, but bounded: one
       line at a time, generation capped by the caller.
     - "webgpu": WebGPU only, safe device (no subgroups).
     - "auto": WebGPU safe device first; WASM only when the
       caller did not require WebGPU (unconstrained device).
       On a constrained phone auto never silently loads the
       model into WASM memory — the admin picks "wasm"
       explicitly if WebGPU is impossible on that GPU. */
  let webgpuUsable = false;
  let safeDevice = null;
  if (backend !== "wasm") {
    if (typeof navigator === "undefined" || !("gpu" in navigator)) {
      errors.push("webgpu: not available (navigator.gpu missing)");
    } else {
      try {
        safeDevice = await createSafeWebGpuDevice();
        if (safeDevice) webgpuUsable = true;
        else errors.push("webgpu: no GPU adapter");
      } catch (error) {
        errors.push("webgpu: safe device request failed (" +
          String((error && error.message) || error) + ")");
      }
    }
  }
  const webgpuOnly = backend === "webgpu" || !!msg.requireWebGpu;
  if (backend !== "wasm" && webgpuOnly && !webgpuUsable) {
    modelBytes = null;
    externalData = null;
    throw new Error(
      "webgpu_required: no WebGPU adapter on this device; " +
      "refusing to load the 1.4 GB model into WASM memory on " +
      "mobile (" + errors.join("; ") +
      "). Choose the WASM backend explicitly in Admin → " +
      "Packages if you want the bounded CPU fallback.");
  }
  const webgpuProvider = () => ({
    name: "webgpu",
    device: safeDevice.device,
    /* Basic validation (not full): full Dawn validation is
       extra shader transforms on a driver that already
       rejects pipelines; basic keeps real error reporting. */
    validationMode: "basic",
    /* Do not retain freed GPU buffers in ORT's caches next to
       the 1.4 GB session on a phone. */
    storageBufferCacheMode: "disabled",
    uniformBufferCacheMode: "disabled",
    queryResolveBufferCacheMode: "disabled",
    defaultBufferCacheMode: "disabled",
  });
  const attempts = backend === "wasm"
    ? [["wasm"]]
    : webgpuUsable
      ? (webgpuOnly ? [[webgpuProvider()]] : [[webgpuProvider()], ["wasm"]])
      : [["wasm"]];
  for (const providers of attempts) {
    try {
      session = await ort.InferenceSession.create(modelBytes, options(providers));
      device = providers[0] === "wasm" ? "wasm" : "webgpu";
      break;
    } catch (error) {
      const name = providers[0] === "wasm" ? "wasm" : "webgpu";
      errors.push(name + ": " + String((error && error.message) || error));
    }
  }
  /* Session owns its weights now (GPU buffers / WASM heap):
     drop the JS-side copies immediately. */
  modelBytes = null;
  externalData = null;
  if (!session) throw new Error("ONNX session failed (" + errors.join("; ") + ")");
  runtime = {
    ort,
    tokenizer,
    session,
    device,
    deviceErrors: errors,
    downloadedBytes,
    backend,
    webgpuFeatures: safeDevice ? safeDevice.requiredFeatures : [],
  };
  return runtime;
}

function buildPrompt(source, target) {
  const language =
    target === "fr" ? "French" : target === "zh" ? "Traditional Chinese" : "English";
  return (
    "<｜hy_begin▁of▁sentence｜><｜hy_User｜>" +
    "Translate the following segment into " + language +
    ", without additional explanation.\n\n" + source +
    "<｜hy_Assistant｜>"
  );
}

async function generate(msg) {
  const started = Date.now();
  const warm = !!runtime;
  let loaded;
  try {
    loaded = await loadRuntime(msg);
  } catch (error) {
    // Load failures are tagged so the main thread can cache
    // the exact error instead of retrying a 1.4 GB load per
    // line, and so the admin trace shows the real cause.
    const wrapped = new Error(
      "load_failed: " + String((error && error.message) || error));
    wrapped.stack = (error && error.stack) || wrapped.stack;
    throw wrapped;
  }
  const loadMs = Date.now() - started;
  const { ort, tokenizer, session, device, deviceErrors, downloadedBytes,
    backend, webgpuFeatures } = loaded;
  self.postMessage({
    type: "progress", id: msg.id, phase: "ready",
    loadMs, device, warm,
  });
  const generationStarted = Date.now();
  let firstTokenMs = null;
  const prompt = buildPrompt(msg.source, msg.target);
  const encoded = tokenizer.encode(prompt, { add_special_tokens: false });
  let ids = Array.from(encoded.ids, (n) => Number(n));
  if (!ids.length) throw new Error("empty prompt encoding");
  const generated = [];
  let logProbSum = 0;
  let past = {};
  for (let i = 0; i < LAYERS; i++) {
    past["past_key_values." + i + ".key"] = new ort.Tensor(
      "float32", new Float32Array(0), [1, KV_HEADS, 0, HEAD_DIM]);
    past["past_key_values." + i + ".value"] = new ort.Tensor(
      "float32", new Float32Array(0), [1, KV_HEADS, 0, HEAD_DIM]);
  }
  let stepIds = ids;
  let position = 0;
  const maxNewTokens = Math.min(
    MAX_NEW_TOKENS,
    Math.max(16, Number(msg.maxNewTokens) || MAX_NEW_TOKENS));
  const disposeTensor = (tensor) => {
    if (tensor && typeof tensor.dispose === "function") {
      try { tensor.dispose(); } catch { /* already released */ }
    }
  };
  try {
  for (let step = 0; step < maxNewTokens; step++) {
    if (cancelledIds.has(msg.id)) {
      const cancelled = new Error("cancelled");
      cancelled.name = "NmtCancelled";
      throw cancelled;
    }
    const seq = stepIds.length;
    const feeds = Object.assign({}, past, {
      input_ids: new ort.Tensor(
        "int64", BigInt64Array.from(stepIds, (n) => BigInt(n)), [1, seq]),
      attention_mask: new ort.Tensor(
        "int64",
        BigInt64Array.from({ length: position + seq }, () => 1n),
        [1, position + seq]),
      position_ids: new ort.Tensor(
        "int64",
        BigInt64Array.from({ length: seq }, (_, k) => BigInt(position + k)),
        [1, seq]),
    });
    const outputs = await session.run(feeds);
    /* Feed tensors (ids/mask/positions) are per-step: release
       them now instead of leaving GPU buffers to the GC. The
       past KV tensors are disposed when replaced below. */
    disposeTensor(feeds.input_ids);
    disposeTensor(feeds.attention_mask);
    disposeTensor(feeds.position_ids);
    const logitsTensor = outputs.logits;
    const dims = logitsTensor.dims;
    const vocab = dims[dims.length - 1];
    const data = logitsTensor.data;
    const offset = (seq - 1) * vocab;
    // Greedy choice with the model's repetition penalty, and
    // the chosen token's log-probability for confidence.
    let bestId = -1;
    let bestLogit = -Infinity;
    let maxLogit = -Infinity;
    for (let v = 0; v < vocab; v++) {
      const value = data[offset + v];
      if (value > maxLogit) maxLogit = value;
    }
    let sumExp = 0;
    for (let v = 0; v < vocab; v++) {
      sumExp += Math.exp(data[offset + v] - maxLogit);
    }
    const logDenominator = maxLogit + Math.log(sumExp);
    const seen = new Set(generated);
    for (let v = 0; v < vocab; v++) {
      let value = data[offset + v];
      if (seen.has(v)) {
        value = value > 0 ? value / REPETITION_PENALTY : value * REPETITION_PENALTY;
      }
      if (value > bestLogit) {
        bestLogit = value;
        bestId = v;
      }
    }
    logProbSum += data[offset + bestId] - logDenominator;
    const nextPast = {};
    for (let i = 0; i < LAYERS; i++) {
      nextPast["past_key_values." + i + ".key"] = outputs["present." + i + ".key"];
      nextPast["past_key_values." + i + ".value"] = outputs["present." + i + ".value"];
    }
    for (const key of Object.keys(past)) disposeTensor(past[key]);
    past = nextPast;
    /* Logits are [1, seq, 120832] float32 (~24 MB on the prompt
       step): dispose right after reading the last position,
       every step, instead of accumulating GPU buffers. */
    disposeTensor(logitsTensor);
    position += seq;
    if (firstTokenMs === null) {
      firstTokenMs = Date.now() - generationStarted;
      self.postMessage({
        type: "progress", id: msg.id, phase: "first_token",
        firstTokenMs,
      });
    }
    if (bestId === EOS_ID) break;
    generated.push(bestId);
    stepIds = [bestId];
  }
  } finally {
    /* KV cache of this line never outlives the line. */
    for (const key of Object.keys(past)) disposeTensor(past[key]);
    past = {};
  }
  const translation = tokenizer
    .decode(generated, { skip_special_tokens: true })
    .trim();
  if (!translation) throw new Error("model produced no text");
  return {
    translation,
    model: msg.modelLabel,
    confidence: generated.length ? logProbSum / generated.length : -Infinity,
    elapsedMs: Date.now() - started,
    downloadedBytes,
    device,
    backend: backend || "auto",
    webgpuFeatures: webgpuFeatures || [],
    deviceErrors: deviceErrors || [],
    loadMs,
    firstTokenMs,
  };
}

self.onmessage = (event) => {
  const msg = event.data || {};
  if (msg.type === "cancel") {
    if (activeIds.has(msg.id)) cancelledIds.add(msg.id);
    else self.postMessage({ type: "cancelled", id: msg.id });
    return;
  }
  if (msg.type !== "translate") return;
  activeIds.add(msg.id);
  queue = queue.then(async () => {
    try {
      const result = await generate(msg);
      self.postMessage({ type: "result", id: msg.id, ok: true, result });
    } catch (error) {
      if (error && error.name === "NmtCancelled") {
        self.postMessage({ type: "cancelled", id: msg.id });
      } else {
        // Full message + stack: never masked by a silent
        // fallback (the caller records both in the admin trace).
        self.postMessage({
          type: "result",
          id: msg.id,
          ok: false,
          error: String((error && error.message) || error),
          stack: String((error && error.stack) || ""),
        });
      }
    } finally {
      cancelledIds.delete(msg.id);
      activeIds.delete(msg.id);
    }
  });
};
