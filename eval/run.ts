/* Lyrics translation evaluation harness (Lam, 2026-12-31).
 *
 *   npm run eval                      -> eval/report_<date>.json
 *   bun eval/run.ts --out eval/baseline.json
 *   bun eval/run.ts --out eval/after_no_nmt.json
 *   bun eval/run.ts --nmt --out eval/after_nmt.json
 *
 * Runs the real offline pipeline (client/src/offline-modules.ts)
 * over eval/lyrics_reference.json (40 bundled-lyrics lines with
 * EN/FR references) and reports chrF, BLEU-4, terminology
 * accuracy, CJK residue rate, path distribution and
 * low-confidence share, per line and aggregated.
 *
 * Holdout: the reference lines themselves are excluded from the
 * exact-sentence / translation-memory table, so the scores
 * measure generalisation to unseen lyrics instead of
 * memorisation of the bundled annotations. Pass
 * --include-reference to measure the in-app behaviour instead
 * (every line then resolves from memory).
 *
 * --nmt additionally runs HY-MT1.5-1.8B-ONNX q4
 * (onnx-community/HY-MT1.5-1.8B-ONNX, single model — OPUS-MT
 * pivot abandoned 2026-12-31) through Transformers.js
 * text-generation when that package is importable in this
 * eval environment. In the web app the runtime is
 * onnxruntime-web 1.31.1 + @huggingface/tokenizers in a Web
 * Worker (Transformers.js itself conflicts with the reviewed
 * package tree: sharp/detect-libc) and the ≈1.4 GB model is
 * click-downloaded per device, so it is not present here:
 * without a local model the report records
 * nmt.status = "not_run" with the reason instead of
 * inventing numbers.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { DATA, LESSONS } from "../client/src/course-data";
import {
  SENTENCE_TRANSLATIONS,
  CONTENT_TRANSLATIONS,
} from "../client/src/lesson-translations";
import { BUNDLED_LYRICS } from "../client/src/lyrics-data";
import {
  DEFAULT_MODULE_SETTINGS,
  EXPRESSIONS,
  cleanGloss,
  isBadGloss,
  pickCedictGloss,
  translateLineOffline,
  type TargetLang,
} from "../client/src/offline-modules";
import { bleu4, chrF, hasCjkResidue, terminology } from "./metrics";
import {
  NMT_VALIDATION_CASES,
  buildNmtValidationReport,
  evaluateValidationCase,
  probeWebGpu,
} from "../client/src/nmt-validation";

const args = process.argv.slice(2);
const outIndex = args.indexOf("--out");
const outPath = outIndex >= 0
  ? args[outIndex + 1]
  : `eval/report_${new Date().toISOString().slice(0, 10)}.json`;
const useNmt = args.includes("--nmt");
const includeReference = args.includes("--include-reference");

interface ReferenceLine {
  id: string;
  song: string;
  source: string;
  jyutping: string;
  reference: { en: string; fr: string } | null;
  register: string;
}
const reference = JSON.parse(
  readFileSync("eval/lyrics_reference.json", "utf8"),
) as { lines: ReferenceLine[] };
const holdout = new Set(
  includeReference ? [] : reference.lines.map((l) => norm(l.source)),
);

function norm(s: string): string {
  return String(s || "").replace(/[\s，。？！、；：,.?!;:()（）「」『』"'’‘·\-—/]+/g, "")
    .replace(/俾/g, "畀").replace(/番/g, "返").replace(/啊/g, "呀").toLowerCase();
}
function cleanChars(s: string): string {
  return String(s || "").replace(/[\s，。？！、；：,.?!;:()（）「」『』"'’‘·\-—/…{}#]/g, "");
}

/* ---- Course dictionary + translation memory (mirrors legacy.ts) ---- */
const byChars = new Map<string, { chars: string; jyut: string; meaning: string; weight: number; gloss: Partial<Record<TargetLang, string>> }>();
function addWord(chars: string, jyut: string, meaning: string, weight: number) {
  const clean = cleanChars(chars);
  if (!clean || /[{}…]/.test(chars)) return;
  const prev = byChars.get(clean);
  if (!prev || weight > prev.weight) {
    byChars.set(clean, { chars: clean, jyut, meaning: meaning || "", weight, gloss: prev?.gloss || {} });
  } else if (!prev.meaning && meaning) prev.meaning = meaning;
}
for (const e of DATA.entries as any[]) addWord(e[0], e[1], (e[2] || [])[0] || "", 3 + (e[5] || 0));
for (const lesson of LESSONS as any[]) {
  for (const b of lesson.b || []) {
    if (b[0] === "c") for (const v of b[2] || []) addWord(v[0], v[1], v[2] || "", 3);
  }
}
const sentences: Record<TargetLang, Map<string, { translation: string; note: string }>> = {
  en: new Map(), fr: new Map(), zh: new Map(),
};
let tmSegments = 0;
for (const lang of ["en", "fr", "zh"] as TargetLang[]) {
  for (const e of (SENTENCE_TRANSLATIONS as any)[lang] || []) {
    const k = norm(e[1]);
    if (k && e[2] && !sentences[lang].has(k)) {
      sentences[lang].set(k, { translation: e[2], note: e[3] || "" });
      tmSegments++;
    }
  }
}
for (const song of Object.values(BUNDLED_LYRICS) as any[]) {
  for (const lang of ["en", "fr", "zh"] as TargetLang[]) {
    const ann = song.annotations?.[lang];
    if (!ann) continue;
    for (const line of ann.lines || []) {
      const k = norm(line.chars);
      if (k && line.translation && !sentences[lang].has(k)) {
        sentences[lang].set(k, { translation: line.translation, note: line.note || "" });
        tmSegments++;
      }
    }
    for (const v of ann.vocab || []) {
      addWord(v.chars, v.jyut, lang === "en" ? v.meaning || "" : "", 4);
      const entry = byChars.get(cleanChars(v.chars));
      if (entry && v.meaning) entry.gloss[lang] = v.meaning;
    }
  }
}
for (const [chars, en, fr, zh] of EXPRESSIONS) {
  const clean = cleanChars(chars);
  if (clean && !byChars.has(clean)) {
    byChars.set(clean, {
      chars: clean, jyut: "", meaning: en || "", weight: 4,
      // Mirror legacy.ts: long expression segments keep their
      // full translation (no comma truncation in the TM).
      expression: clean.length >= 4,
      gloss: { en: en || "", fr: fr || "", zh: zh || "" },
    });
  }
}
tmSegments += byChars.size;

const trCache = new Map<string, string>();
for (const lang of ["fr", "zh"] as const) {
  for (const [src, dst] of (CONTENT_TRANSLATIONS as any)[lang] || []) {
    trCache.set(`${lang}|${src}`, dst);
  }
}
function offlineGloss(entry: any, target: TargetLang): string {
  if (!entry) return "";
  if (entry.gloss?.[target]) {
    if (entry.expression) {
      const full = String(entry.gloss[target]).replace(/\[[^\]]*\]/g, "").trim();
      return isBadGloss(full) ? "" : full;
    }
    const g = cleanGloss(entry.gloss[target]);
    return isBadGloss(g) ? "" : g;
  }
  const meaning = String(entry.meaning || "").split(/\s*;\s*/)[0]
    .replace(/\s*\/\s*.*$/, "").trim();
  if (!meaning) return "";
  const raw = target === "en"
    ? meaning
    : trCache.get(`${target}|${meaning}`) || trCache.get(`${target}|${entry.meaning}`) || meaning;
  const g = cleanGloss(raw);
  return isBadGloss(g) ? "" : g;
}

/* ---- CC-CEDICT ---- */
let cedict: Record<string, string[]> = {};
try {
  const data = JSON.parse(
    readFileSync("node_modules/cc-cedict/data/dictionary.json", "utf8"),
  );
  for (const row of data.all || []) {
    if (!Array.isArray(row) || row.length < 4) continue;
    const [traditional, simplified, , english] = row;
    const defs = (Array.isArray(english) ? english : [english])
      .map((d: unknown) => String(d || "").trim()).filter(Boolean);
    if (!defs.length) continue;
    if (traditional && !cedict[traditional]) cedict[traditional] = defs;
    if (simplified && !cedict[simplified]) cedict[simplified] = defs;
  }
} catch {
  cedict = {};
}
function cedictGloss(word: string): string {
  const defs = cedict[word] || [];
  const gloss = cleanGloss(pickCedictGloss(defs, true));
  return isBadGloss(gloss) ? "" : gloss;
}

function depsFor(target: TargetLang) {
  const exact = (line: string) => {
    if (holdout.has(norm(line))) return null;
    const hit = sentences[target].get(norm(line));
    return hit ? { translation: hit.translation, note: hit.note } : null;
  };
  return {
    exact,
    // Translation memory: exact course sentence / bundled line,
    // or a whole line that is a course vocabulary entry.
    tm: (line: string) => {
      const hit = exact(line);
      if (hit) return { ...hit, segments: 1, kind: "sentence" };
      const entry = byChars.get(cleanChars(line));
      if (entry) {
        const gloss = offlineGloss(entry, target);
        if (gloss) return { translation: gloss, note: "", segments: 1, kind: "vocab" };
      }
      return null;
    },
    course: (word: string, t: TargetLang) => {
      const entry = byChars.get(word);
      if (!entry) return null;
      const gloss = offlineGloss(entry, t);
      if (!gloss) return null;
      return {
        gloss, jyut: entry.jyut || "", source: "course" as const,
        weight: entry.weight || 0,
        glossIsEnglishFallback: t === "fr" && gloss === offlineGloss(entry, "en"),
      };
    },
    cedict: (word: string, t: TargetLang) => {
      const en = cedictGloss(word);
      if (!en) return null;
      const gloss = t === "zh" ? word
        : t === "fr" ? (cleanGloss(trCache.get(`fr|${en}`) || "") || en)
        : en;
      return {
        gloss, jyut: "", source: "cedict" as const,
        glossIsEnglishFallback: t === "fr" && gloss === en,
      };
    },
  };
}

const glossary = new Map<string, string>();
for (const e of DATA.entries as any[]) {
  const chars = cleanChars(e[0]);
  const gloss = cleanGloss((e[2] || [])[0] || "");
  if (chars.length >= 2 && gloss && !isBadGloss(gloss) && !glossary.has(chars)) {
    glossary.set(chars, gloss);
  }
}

/* ---- Optional NMT (only when the package is installed) ---- */
interface NmtResult { en: string; fr: string; model: string; elapsedMs: number }
let nmtStatus: Record<string, unknown> = { status: useNmt ? "pending" : "not_requested" };
let nmtTranslate: ((source: string) => Promise<NmtResult>) | null = null;
if (useNmt) {
  try {
    // Variable specifier: the package is optional at build time.
    const spec = "@huggingface/transformers";
    const mod: any = await import(/* @vite-ignore */ spec);
    const generator = await mod.pipeline(
      "text-generation",
      "onnx-community/HY-MT1.5-1.8B-ONNX",
      { dtype: "q4" },
    );
    const translate = async (source: string, language: string) => {
      const out = await generator(
        [{ role: "user", content: `Translate the following segment into ${language}, without additional explanation.\n\n${source}` }],
        { max_new_tokens: 128, do_sample: false },
      );
      const text = out?.[0]?.generated_text;
      return Array.isArray(text) ? String(text.at(-1)?.content || "") : String(text || "");
    };
    nmtTranslate = async (source: string) => {
      const started = Date.now();
      const en = await translate(source, "English");
      const fr = await translate(source, "French");
      return {
        en, fr,
        model: "onnx-community/HY-MT1.5-1.8B-ONNX (q4)",
        elapsedMs: Date.now() - started,
      };
    };
    nmtStatus = { status: "ran", model: "onnx-community/HY-MT1.5-1.8B-ONNX, q4" };
  } catch (error) {
    nmtStatus = {
      status: "not_run",
      model: "onnx-community/HY-MT1.5-1.8B-ONNX (q4)",
      reason: `HY-MT was not run in this eval environment: @huggingface/transformers is not importable here (it conflicts with the artifact's reviewed package tree via sharp/detect-libc; the web app runs the same model on onnxruntime-web 1.31.1 + @huggingface/tokenizers in a Web Worker) and the ≈1.4 GB q4 model is click-downloaded per device, not present here. No NMT numbers were produced or invented; scores below are the no-NMT pipeline. Import error: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

const settings = DEFAULT_MODULE_SETTINGS;
const rows: any[] = [];
for (const line of reference.lines) {
  const started = Date.now();
  const en = translateLineOffline(line.source, "en", depsFor("en") as any, settings);
  const fr = translateLineOffline(line.source, "fr", depsFor("fr") as any, settings);
  let outputEn = en.translation;
  let outputFr = fr.translation;
  let path = en.path;
  let model: string | null = null;
  let elapsedMs = Date.now() - started;
  if (nmtTranslate && en.path !== "TRANSLATION_MEMORY" && en.path !== "PHRASE_TABLE") {
    const nmt = await nmtTranslate(line.source);
    if (nmt.en) {
      outputEn = nmt.en;
      outputFr = nmt.fr || outputFr;
      path = "NMT" as typeof path;
      model = nmt.model;
      elapsedMs += nmt.elapsedMs;
    }
  }
  const term = terminology(line.source, outputEn, glossary);
  rows.push({
    id: line.id, song: line.song, source: line.source, jyutping: line.jyutping,
    register: line.register, path, model,
    confidence: Math.round(en.confidence * 1000) / 1000,
    elapsed_ms: elapsedMs,
    output: { en: outputEn, fr: outputFr },
    reference: line.reference,
    chrF: line.reference ? {
      en: round(chrF(outputEn, line.reference.en)),
      fr: round(chrF(outputFr, line.reference.fr)),
    } : null,
    bleu4: line.reference ? {
      en: round(bleu4(outputEn, line.reference.en)),
      fr: round(bleu4(outputFr, line.reference.fr)),
    } : null,
    terminology: { preserved: term.preserved, total: term.total, terms: term.terms },
    residue: hasCjkResidue(outputEn) || hasCjkResidue(outputFr),
    lowConfidence: en.lowConfidence,
  });
}

function round(n: number): number { return Math.round(n * 10000) / 10000; }
function mean(values: number[]): number {
  return values.length ? round(values.reduce((s, v) => s + v, 0) / values.length) : 0;
}
function aggregate(subset: any[]) {
  const scored = subset.filter((r) => r.reference);
  const termTotal = subset.reduce((s, r) => s + r.terminology.total, 0);
  const termPreserved = subset.reduce((s, r) => s + r.terminology.preserved, 0);
  const paths: Record<string, number> = {};
  for (const r of subset) paths[r.path] = (paths[r.path] || 0) + 1;
  return {
    lines: subset.length,
    chrF: { en: mean(scored.map((r) => r.chrF.en)), fr: mean(scored.map((r) => r.chrF.fr)) },
    bleu4: { en: mean(scored.map((r) => r.bleu4.en)), fr: mean(scored.map((r) => r.bleu4.fr)) },
    terminologyAccuracy: termTotal ? round(termPreserved / termTotal) : null,
    terminology: { preserved: termPreserved, total: termTotal },
    residueRate: subset.length
      ? round(subset.filter((r) => r.residue).length / subset.length) : 0,
    lowConfidenceRate: subset.length
      ? round(subset.filter((r) => r.lowConfidence).length / subset.length) : 0,
    paths,
  };
}

const proofLines: { source: string; target: "en" | "fr" }[] = [
  { source: "銀幕上那對伴侶", target: "en" },
  { source: "橋段俗套我都竟有眼淚暗湧", target: "fr" },
  { source: "冷風憂鬱心吹", target: "en" },
  { source: "刻我心扉", target: "en" },
  { source: "你一點一點成記憶", target: "en" },
  { source: "愛只因擁有方空虛", target: "en" },
];
const proof = proofLines.map(({ source, target }) => {
  const res = translateLineOffline(source, target, depsFor(target) as any, settings);
  return {
    source, target, translation: res.translation, path: res.path,
    confidence: round(res.confidence),
    provenance: {
      path: res.path, model: null, confidence: round(res.confidence),
      elapsed_ms: 0, downloaded_bytes: 0,
      nmt: useNmt ? nmtStatus.status : "not_requested",
    },
  };
});

/* Forced-validation cases (Lam, 2026-12-31): 3 phrases must
 * come from HY-MT, 心扉 from translation memory. Without a
 * locally runnable model the traces are the honest fallback
 * traces and the report status is not_run — never [NMT]. */
const validationCases = [];
for (const testCase of NMT_VALIDATION_CASES) {
  if (testCase.expectedPath === "TRANSLATION_MEMORY") {
    const res = translateLineOffline(
      testCase.source, testCase.target, depsFor(testCase.target) as any, settings);
    validationCases.push(evaluateValidationCase(testCase, {
      translation: res.translation, path: res.path, model: null,
      confidence: res.confidence, elapsedMs: 0, downloadedBytes: 0,
    }));
    continue;
  }
  if (nmtTranslate) {
    const nmt = await nmtTranslate(testCase.source);
    const translation = testCase.target === "fr" ? nmt.fr : nmt.en;
    validationCases.push(evaluateValidationCase(testCase, {
      translation, path: "NMT", model: nmt.model,
      confidence: null, elapsedMs: nmt.elapsedMs, downloadedBytes: 0,
    }));
  } else {
    const res = translateLineOffline(
      testCase.source, testCase.target, depsFor(testCase.target) as any, settings);
    validationCases.push(evaluateValidationCase(testCase, {
      translation: res.translation, path: res.path, model: null,
      confidence: res.confidence, elapsedMs: 0, downloadedBytes: 0,
      nmtError: useNmt ? "not_installed" : "not_requested",
    }));
  }
}
const validationReport = buildNmtValidationReport({
  webgpu: await probeWebGpu(undefined),
  modelState: nmtTranslate ? "installed" : "not_installed",
  downloadedBytes: 0,
  downloadedAt: null,
  cases: validationCases,
  downloadError: useNmt && !nmtTranslate
    ? "model not downloaded in this eval environment (click-download per device in the web app; admin ?validate_nmt=1 forces it there)"
    : "",
});

const report = {
  generatedAt: new Date().toISOString(),
  holdout: !includeReference,
  referenceLines: reference.lines.length,
  translationMemorySegments: tmSegments,
  courseVocabEntries: (DATA.entries as any[]).length,
  lessons: (LESSONS as any[]).length,
  nmt: nmtStatus,
  aggregate: aggregate(rows),
  byRegister: Object.fromEntries(
    [...new Set(rows.map((r) => r.register))].map((reg) => [
      reg, aggregate(rows.filter((r) => r.register === reg)),
    ]),
  ),
  proof,
  validation: validationReport,
  rows,
};

console.log("source | path | EN output | chrF-en | BLEU-en | terms");
for (const r of rows) {
  console.log(`${r.source} | [${r.path}] | ${r.output.en} | ${r.chrF?.en ?? "—"} | ${r.bleu4?.en ?? "—"} | ${r.terminology.preserved}/${r.terminology.total}`);
}
console.log("\nAggregate:", JSON.stringify(report.aggregate, null, 2));
console.log("By register:", JSON.stringify(report.byRegister, null, 2));
console.log("Proof:", JSON.stringify(proof, null, 2));
console.log("NMT:", JSON.stringify(nmtStatus));
console.log("Validation:", JSON.stringify(validationReport, null, 2));
if (useNmt) {
  writeFileSync("eval/nmt_validation.json", JSON.stringify(validationReport, null, 2) + "\n");
  console.log("Validation report written to eval/nmt_validation.json");
}
if (outPath) {
  writeFileSync(outPath, JSON.stringify(report, null, 2) + "\n");
  console.log(`Report written to ${outPath}`);
}
