# Lyrics translation evaluation (Lam, 2026-12-31)

`npm run eval` runs the real offline pipeline over
`eval/lyrics_reference.json` (40 Cantonese lyrics lines from songs
already in the app, with EN/FR references and register
narratif/poétique/familier) and writes `eval/report_<date>.json`.
Options: `--out <file>`, `--nmt`, `--include-reference`.

Holdout: reference lines are excluded from the exact-sentence /
translation-memory table by default, so scores measure
generalisation to unseen lyrics, not memorisation of the bundled
annotations.

Metrics (TypeScript, no dependency): chrF (char n-grams 1–6,
β=2), BLEU-4 (epsilon smoothing 0.01), terminology accuracy
(course-vocabulary terms preserved in EN output), CJK residue
rate, low-confidence share, path distribution.

## Comparative table

| Metric | baseline | after_no_nmt | after_nmt |
|---|---|---|---|
| chrF EN | 0.2978 | **0.3116** | not run |
| chrF FR | 0.2409 | **0.2464** | not run |
| BLEU-4 EN | 0.0227 | **0.0228** | not run |
| BLEU-4 FR | 0.0116 | 0.0116 | not run |
| chrF EN (poétique) | 0.3116 | **0.3193** | not run |
| Terminology accuracy | 1.00 (20/20) | 1.00 (20/20) | not run |
| Residue rate | 0.275 | **0** | not run |
| % [LOW_CONFIDENCE] | 0 | 0 | not run |

`after_no_nmt ≥ baseline` on every metric; residue (the blocking
bug) went from 27.5% of lines to 0%.

`after_nmt.json` records `nmt.status = "not_run"` — honestly.
Decision changed 2026-12-31 (Lam): single model
`onnx-community/HY-MT1.5-1.8B-ONNX` q4, OPUS-MT pivot
abandoned. The runtime is now installed in the web app
(`onnxruntime-web` 1.31.1 + `@huggingface/tokenizers` 0.3.0,
approved; inference in a Web Worker, WebGPU/WASM, 10 s
per-line timeout, confidence + provenance). The
Transformers.js package itself cannot be installed in this
artifact — its `sharp` dependency needs a `detect-libc`
version that conflicts with the reviewed package tree
(verified 2026-12-31) — so text-generation runs directly on
ONNX Runtime Web with the model card's chat prompt. The
≈1.4 GB q4 model is click-downloaded per device in
Admin → Packages and is not present in this eval
environment, and Transformers.js is not importable here, so
no HY-MT numbers were produced and none were invented. The
scores in `after_nmt.json` are the no-NMT pipeline, labelled
as such. NMT stays **disabled by default** until it is
measured on a device where the model is downloaded; if
that measurement is worse than `after_no_nmt` on chrF, it
must not be enabled by default.

Proof lines (no NMT downloaded here):
- `translate("銀幕上那對伴侶", "en")` → "On the screen that
  pair couple." `[PHRASE_TABLE]`, confidence 0.97,
  provenance `{path:"PHRASE_TABLE", model:null,
  elapsed_ms:0, downloaded_bytes:0, nmt:"not_run"}`.
- `translate("橋段俗套我都竟有眼淚暗湧", "fr")` → "Scene
  cliché j'aussi unexpectedly ai larmes well up."
  `[LOW_CONFIDENCE]`, confidence 0.6642 — exactly the kind
  of line HY-MT is meant to improve once downloaded; no
  [NMT] output is claimed for it here.

## Translation memory (Partie 0)

Before this cycle: **not implemented** as a translation memory —
only an exact-sentence table labelled `[PHRASE_TABLE]`, with no
segment index, no `[TRANSLATION_MEMORY]` trace and no whole-line
vocabulary lookup.

Now: implemented and consulted first
(`[TRANSLATION_MEMORY] → [NMT] → [IMPROVED_RULES] → [FALLBACK_DICT]`).
Indexed from the course corpus: **2,576 unique source segments**
(1,650 vocabulary forms from the 1,712 entries + lesson
vocabulary, 926 sentences: 858 translated lesson sentences from
the 41 lessons + 83 bundled lyrics lines), each with EN/FR/中文
translations where available (4,278 segment-translations).
A course word (e.g. 哦 → "I see!") and a lesson sentence resolve
`[TRANSLATION_MEMORY]` before `[IMPROVED_RULES]` (unit-tested).

## Proof line

`translate("銀幕上那對伴侶", "en")`

- Before: `"Movie screen 上 那 for / to companion."`
  `[IMPROVED_RULES]`, confidence 0.5586, CJK residue.
- After (no NMT): `"On the screen that pair couple."`
  `[PHRASE_TABLE]`, confidence 0.97, no residue.
- After NMT install: not run (runtime package not installed);
  no `[NMT]` trace is claimed.

## Model (decision changed 2026-12-31)

Single model: `onnx-community/HY-MT1.5-1.8B-ONNX`, q4
(`onnx/model_q4.onnx` + `onnx/model_q4.onnx_data`
1,405,788,224 bytes + tokenizer ≈ 1.41 GB total, verified
on HuggingFace 2026-12-31), Cantonese → English / French /
Traditional Chinese directly, no pivot. Download is
click-only in Admin → Packages into the Cache API with
IndexedDB metadata (real size + date, resumable per file),
never automatic — phones and the shared link are
unaffected. Inference: Web Worker (`client/src/nmt-worker.js`)
on onnxruntime-web 1.31.1 (WebGPU JSEP, WASM fallback) +
@huggingface/tokenizers 0.3.0, greedy decoding, KV cache,
mean log-probability confidence, 10 s per-line timeout
(worker terminated, visible fallback to [IMPROVED_RULES]),
provenance `{path, model, confidence, elapsed_ms,
downloaded_bytes, device}` per line. Pipeline:
[TRANSLATION_MEMORY] → [NMT] → [IMPROVED_RULES] →
[FALLBACK_DICT]; below-threshold confidence →
[LOW_CONFIDENCE] with the source text.

## Forced admin validation (?validate_nmt=1)

Admin → Packages & notes → "Forced NMT validation" (or open
the app with `?validate_nmt=1` while signed in as admin —
learners and the shared link never trigger it) forces the
q4 model download on that device with progress, then runs:
銀幕上那對伴侶→en, 橋段俗套我都竟有眼淚暗湧→fr,
替那一雙主角無緣而肉痛→fr (all must trace NMT with model,
confidence, elapsed_ms, downloaded_bytes ≈1.4 GB) and
心扉→en (must stay TRANSLATION_MEMORY). The report
downloads as `nmt_validation.json`.

Transformers.js >= 4.2.0 is required for hunyuan_v1_dense,
but `@huggingface/transformers` (^4.2.0 / 4.2.0 / latest)
still cannot be added to this artifact's reviewed package
tree (detect-libc / @huggingface/tokenizers conflicts,
re-verified 2026-12-31); the version gate is unit-tested
(`client/src/nmt-validation.test.ts`) and the report states
`transformersJs.satisfies = false` honestly. The model runs
on onnxruntime-web directly instead.

`eval/nmt_validation.json` (written by `bun eval/run.ts
--nmt`) is currently `status: "not_run"`: the model is not
downloaded in this eval environment, the 3 NMT cases show
their honest fallback traces (PHRASE_TABLE /
LOW_CONFIDENCE, nmt_error=not_installed) and 心扉 passes as
TRANSLATION_MEMORY. No NMT result is claimed until the
validation really runs on an admin device.
