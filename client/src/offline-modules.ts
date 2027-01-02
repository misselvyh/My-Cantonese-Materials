/* Offline language modules for the lyrics (Lam, 2026-12-31).
 *
 * What is actually installed in this web app, and what is not:
 * - to-jyutping 3.1.2 (CanCLID): complete Cantonese reading
 *   dictionary, preloaded in the bundle.
 * - cc-cedict 1.2.1: complete CC-CEDICT Chinese→English data,
 *   shipped as an app asset, loaded lazily, then cached.
 * - The course data itself (lessons, vocabulary, hard-coded
 *   EN/FR/中文 sentence translations, bundled lyrics).
 * - This module: Cantonese segmentation (dynamic programming over
 *   expressions + course words + CC-CEDICT), an expression table,
 *   grammar handling for Cantonese function words, EN/FR/中文
 *   post-processing and a confidence score.
 *
 * Lam changed the NMT decision on 2026-12-31: single model
 * onnx-community/HY-MT1.5-1.8B-ONNX q4 (OPUS-MT pivot
 * abandoned), desktop-first, explicit click-download only
 * (≈1.4 GB, browser cache), Web Worker inference, WebGPU or
 * WASM, 10 s per-line timeout falling back visibly to
 * [IMPROVED_RULES]. Pipeline order:
 * [TRANSLATION_MEMORY] → [NMT] → [IMPROVED_RULES] →
 * [FALLBACK_DICT]. The translation memory (course vocabulary +
 * 41 translated lessons + bundled lyrics, EN/FR/中文) is built
 * in legacy.ts and consulted before everything else; it needs
 * no model and no download. The NMT layer lives in nmt.ts +
 * nmt-worker.js: onnxruntime-web 1.31.1 and
 * @huggingface/tokenizers 0.3.0 are installed (approved);
 * the Transformers.js package itself conflicts with the
 * reviewed package tree (sharp/detect-libc), so
 * text-generation runs directly on ONNX Runtime Web. Until
 * the admin downloads the model on a device, no [NMT] trace
 * is produced there — the trace says [TRANSLATION_MEMORY] /
 * [PHRASE_TABLE] / [IMPROVED_RULES] / [FALLBACK_DICT] /
 * [LOW_CONFIDENCE], honestly. The previous word-by-word
 * pipeline stays as the labelled fallback when the improved
 * module is disabled in Admin → Packages.
 *
 * Scope (Lam): the improved translation and the literary-jyutping
 * priority apply to the lyrics only. The Tools keep their existing
 * behaviour; package on/off switches are app-wide because the
 * packages themselves are.
 */

export type TargetLang = "en" | "fr" | "zh";

export interface ModuleSettings {
  course: { enabled: boolean };
  toJyutping: { enabled: boolean; literaryFirst: boolean };
  ccCedict: { enabled: boolean; maxWordLength: number; filterProperNouns: boolean };
  expressions: { enabled: boolean };
  improved: { enabled: boolean; lowConfidenceThreshold: number; showLowConfidence: boolean };
  postProcessing: { enabled: boolean };
  fallback: { enabled: boolean };
  teacherRegion: { enabled: boolean };
  /** Translation memory built from the course corpus. */
  translationMemory: { enabled: boolean };
  /** HY-MT1.5-1.8B-ONNX q4 NMT (desktop-first, click-download,
   *  cached). Disabled by default until eval proves it does
   *  not regress on a device where the model is downloaded. */
  nmt: {
    enabled: boolean;
    /** Per-line inference timeout; on timeout the line falls
     *  back visibly to [IMPROVED_RULES]. */
    timeoutMs: number;
    /** Mean log-probability per token below which the NMT
     *  output is rejected as [LOW_CONFIDENCE]. */
    confidenceThreshold: number;
    /** Inference backend choice (admin, 2027-01-02):
     *  "auto" = WebGPU safe device, WASM only where the device
     *  is not memory-constrained; "webgpu" = WebGPU only;
     *  "wasm" = CPU WASM explicitly (slow, ~1.4 GB heap, one
     *  line at a time — the honest fallback when the GPU
     *  driver rejects the MatMulNBits pipeline). */
    backend: "auto" | "webgpu" | "wasm";
    /** Legacy field from the abandoned OPUS-MT pivot; kept so
     *  saved settings still validate, ignored by the app. */
    yueZhRepo: string;
  };
}

export const DEFAULT_MODULE_SETTINGS: ModuleSettings = {
  course: { enabled: true },
  toJyutping: { enabled: true, literaryFirst: true },
  ccCedict: { enabled: true, maxWordLength: 6, filterProperNouns: true },
  expressions: { enabled: true },
  improved: { enabled: true, lowConfidenceThreshold: 55, showLowConfidence: true },
  postProcessing: { enabled: true },
  fallback: { enabled: true },
  teacherRegion: { enabled: true },
  translationMemory: { enabled: true },
  nmt: { enabled: false, timeoutMs: 10000, confidenceThreshold: -1.2, backend: "auto", yueZhRepo: "" },
};

function boolOr(value: unknown, fallback: boolean): boolean {
  return typeof value === "boolean" ? value : fallback;
}

/** A saved number, or the default when absent/invalid. null and
 *  "" must not become 0 (Number(null) === 0): an unset NMT
 *  confidence threshold falls back to the -1.2 default, while an
 *  explicitly saved value (e.g. -1.5) is preserved as-is. */
function numOr(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const n = Number(value);
    if (Number.isFinite(n)) return n;
  }
  return fallback;
}

export function normalizeModuleSettings(raw: unknown): ModuleSettings {
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const d = DEFAULT_MODULE_SETTINGS;
  const sec = (key: string) =>
    (r[key] && typeof r[key] === "object" ? r[key] : {}) as Record<string, any>;
  const threshold = Number(sec("improved").lowConfidenceThreshold);
  const maxLen = Number(sec("ccCedict").maxWordLength);
  return {
    course: { enabled: boolOr(sec("course").enabled, d.course.enabled) },
    toJyutping: {
      enabled: boolOr(sec("toJyutping").enabled, d.toJyutping.enabled),
      literaryFirst: boolOr(sec("toJyutping").literaryFirst, d.toJyutping.literaryFirst),
    },
    ccCedict: {
      enabled: boolOr(sec("ccCedict").enabled, d.ccCedict.enabled),
      maxWordLength: Number.isFinite(maxLen)
        ? Math.min(8, Math.max(2, Math.round(maxLen)))
        : d.ccCedict.maxWordLength,
      filterProperNouns: boolOr(
        sec("ccCedict").filterProperNouns,
        d.ccCedict.filterProperNouns,
      ),
    },
    expressions: { enabled: boolOr(sec("expressions").enabled, d.expressions.enabled) },
    improved: {
      enabled: boolOr(sec("improved").enabled, d.improved.enabled),
      lowConfidenceThreshold: Number.isFinite(threshold)
        ? Math.min(95, Math.max(10, Math.round(threshold)))
        : d.improved.lowConfidenceThreshold,
      showLowConfidence: boolOr(
        sec("improved").showLowConfidence,
        d.improved.showLowConfidence,
      ),
    },
    postProcessing: {
      enabled: boolOr(sec("postProcessing").enabled, d.postProcessing.enabled),
    },
    fallback: { enabled: boolOr(sec("fallback").enabled, d.fallback.enabled) },
    teacherRegion: {
      enabled: boolOr(sec("teacherRegion").enabled, d.teacherRegion.enabled),
    },
    translationMemory: {
      enabled: boolOr(sec("translationMemory").enabled, d.translationMemory.enabled),
    },
    nmt: {
      enabled: boolOr(sec("nmt").enabled, d.nmt.enabled),
      timeoutMs: Math.min(60000, Math.max(1000,
        Math.round(numOr(sec("nmt").timeoutMs, d.nmt.timeoutMs)))),
      confidenceThreshold: Math.min(0, Math.max(-6,
        numOr(sec("nmt").confidenceThreshold, d.nmt.confidenceThreshold))),
      backend: (["auto", "webgpu", "wasm"].includes(sec("nmt").backend)
        ? sec("nmt").backend
        : d.nmt.backend) as ModuleSettings["nmt"]["backend"],
      yueZhRepo: typeof sec("nmt").yueZhRepo === "string"
        ? sec("nmt").yueZhRepo.slice(0, 120)
        : d.nmt.yueZhRepo,
    },
  };
}

export interface PackageInfo {
  id: string;
  name: string;
  version: string;
  installed: boolean;
  /** Settings section that controls it, when configurable. */
  section?: keyof ModuleSettings;
  coverage: string;
}

export const PACKAGE_REGISTRY: PackageInfo[] = [
  { id: "course", name: "Course data (lessons, vocabulary, sentence translations)", version: "built-in", installed: true, section: "course", coverage: "41 lessons · 1,712 vocabulary entries · hard-coded EN/FR/中文 translations" },
  { id: "toJyutping", name: "to-jyutping (CanCLID)", version: "3.1.2", installed: true, section: "toJyutping", coverage: "complete Cantonese reading dictionary, preloaded in the bundle" },
  { id: "ccCedict", name: "cc-cedict (CC-CEDICT data)", version: "1.2.1", installed: true, section: "ccCedict", coverage: "125,576 Chinese→English entries, loaded lazily then cached" },
  { id: "expressions", name: "Cantonese expression table (built-in)", version: "built-in", installed: true, section: "expressions", coverage: "multi-word expressions, idioms and lyric phrases in EN/FR/中文" },
  { id: "improved", name: "Improved offline translation pipeline (built-in)", version: "built-in", installed: true, section: "improved", coverage: "Cantonese segmentation + grammar rules + confidence, lyrics only" },
  { id: "postProcessing", name: "EN/FR/中文 post-processing (built-in)", version: "built-in", installed: true, section: "postProcessing", coverage: "French elision and spacing, English capitalisation/contractions, Chinese full-width punctuation" },
  { id: "fallback", name: "Word-by-word fallback (previous pipeline)", version: "built-in", installed: true, section: "fallback", coverage: "longest-match dictionary translation, kept as fallback" },
  { id: "teacherRegion", name: "Canton vs Hong Kong teacher notes (built-in)", version: "built-in", installed: true, section: "teacherRegion", coverage: "regional vocabulary distinction and cultural notes per lesson" },
  { id: "translationMemory", name: "Translation memory (course corpus)", version: "built-in", installed: true, section: "translationMemory", coverage: "1,712 vocabulary entries + 41 translated lessons + bundled lyrics, EN/FR/中文; consulted before NMT and rules" },
  { id: "nmtHyMt", name: "HY-MT1.5-1.8B-ONNX q4 — onnx-community/HY-MT1.5-1.8B-ONNX", version: "q4", installed: false, section: "nmt", coverage: "single neural model (OPUS-MT pivot abandoned 2026-12-31): Cantonese → English / French / Traditional Chinese, ≈1.4 GB, click-download in Admin → Packages, cached on this device only, never automatic (mobile / shared link safe)" },
  { id: "nmtTokenizer", name: "HY-MT tokenisation (tokenizer.json)", version: "q4 bundle", installed: false, section: "nmt", coverage: "tokenizer files download together with the model above; @huggingface/tokenizers 0.3.0 runtime is installed in the app" },
  { id: "nmtBrowser", name: "NMT runtime — ONNX Runtime Web 1.31.1 (Web Worker)", version: "1.31.1", installed: true, section: "nmt", coverage: "onnxruntime-web + @huggingface/tokenizers installed (approved); Transformers.js package itself conflicts with the reviewed package tree (sharp/detect-libc), so text-generation runs directly on ONNX Runtime Web in a Web Worker. WebGPU when available, WASM otherwise, 10 s per-line timeout → improved rules. No neural-model output until the model is downloaded and really runs." },
];

/* ================= Literary jyutping priority (lyrics) =================
 * Hong Kong colloquial speech drops the initial ng- of a family of
 * characters (愛 oi³, 安 on¹, 屋 uk¹…); the literary / dictionary
 * reading keeps it (愛 ngoi³, 安 ngon¹, 屋 nguk¹). For the lyrics,
 * Lam wants the literary reading first. Word-level overrides win,
 * then character overrides (only when the syllable found is the
 * colloquial zero-initial form, so a genuinely different reading
 * is never rewritten). */
export const LITERARY_WORD_JYUTPING: Record<string, string> = {
  "愛": "ngoi3", "愛情": "ngoi3 cing4", "愛人": "ngoi3 jan4",
  "愛心": "ngoi3 sam1", "愛上": "ngoi3 soeng5", "愛慕": "ngoi3 mou6",
  "愛惜": "ngoi3 sik1", "愛護": "ngoi3 wu6", "愛意": "ngoi3 ji3",
  "愛戀": "ngoi3 lyun2", "愛火": "ngoi3 fo2", "愛河": "ngoi3 ho4",
  "愛海": "ngoi3 hoi2", "愛夢": "ngoi3 mung6", "愛歌": "ngoi3 go1",
  "愛恨": "ngoi3 han6", "愛你": "ngoi3 nei5", "愛我": "ngoi3 ngo5",
  "可愛": "ho2 ngoi3", "親愛": "can1 ngoi3", "戀愛": "lyun2 ngoi3",
  "相愛": "soeng1 ngoi3", "熱愛": "jit6 ngoi3", "喜愛": "hei2 ngoi3",
  "偏愛": "pin1 ngoi3", "溺愛": "nik6 ngoi3", "寵愛": "cung2 ngoi3",
  "摯愛": "zi3 ngoi3", "真愛": "zan1 ngoi3", "恩愛": "jan1 ngoi3",
  "深愛": "sam1 ngoi3", "至愛": "zi3 ngoi3", "被愛": "bei6 ngoi3",
  "憂郁": "jau1 wat1", "憂鬱": "jau1 wat1",
  "憂憂郁郁": "jau1 jau1 wat1 wat1", "憂憂鬱鬱": "jau1 jau1 wat1 wat1",
  "冷風": "laang5 fung1", "心裏": "sam1 leoi5", "心裡": "sam1 leoi5",
  "心中": "sam1 zung1", "心入面": "sam1 jap6 min6",
};

/* character -> [colloquial syllable, literary syllable] */
export const LITERARY_CHAR_JYUTPING: Record<string, [string, string]> = {
  "愛": ["oi3", "ngoi3"], "哀": ["oi1", "ngoi1"], "埃": ["oi1", "ngoi1"],
  "藹": ["oi2", "ngoi2"], "靄": ["oi2", "ngoi2"], "礙": ["oi6", "ngoi6"],
  "傲": ["ou6", "ngou6"], "澳": ["ou3", "ngou3"], "奧": ["ou3", "ngou3"],
  "懊": ["ou3", "ngou3"], "襖": ["ou2", "ngou2"], "歐": ["au1", "ngau1"],
  "嘔": ["au2", "ngau2"], "偶": ["au5", "ngau5"], "坳": ["aau3", "ngaau3"],
  "拗": ["aau2", "ngaau2"], "惡": ["ok3", "ngok3"], "屋": ["uk1", "nguk1"],
  "握": ["ak1", "ngak1"], "厄": ["ak1", "ngak1"], "額": ["aak6", "ngaak6"],
  "安": ["on1", "ngon1"], "按": ["on3", "ngon3"], "岸": ["on6", "ngon6"],
  "鞍": ["on1", "ngon1"], "暗": ["am3", "ngam3"], "庵": ["am1", "ngam1"],
  "鵪": ["am1", "ngam1"], "諳": ["am1", "ngam1"], "巖": ["aam4", "ngaam4"],
  "岩": ["aam4", "ngaam4"], "癌": ["aam4", "ngaam4"], "顏": ["aan4", "ngaan4"],
  "眼": ["aan5", "ngaan5"], "雁": ["aan6", "ngaan6"], "晏": ["aan3", "ngaan3"],
  "牙": ["aa4", "ngaa4"], "芽": ["aa4", "ngaa4"], "雅": ["aa5", "ngaa5"],
  "衙": ["aa4", "ngaa4"], "崖": ["aai4", "ngaai4"], "涯": ["aai4", "ngaai4"],
  "捱": ["aai4", "ngaai4"], "艾": ["aai6", "ngaai6"], "藝": ["ai6", "ngai6"],
  "危": ["ai4", "ngai4"], "魏": ["ai6", "ngai6"], "外": ["oi6", "ngoi6"],
  "臥": ["o6", "ngo6"], "餓": ["o6", "ngo6"], "峨": ["o4", "ngo4"],
  "蛾": ["o4", "ngo4"], "俄": ["o4", "ngo4"], "鵝": ["o4", "ngo4"],
  "訛": ["o4", "ngo4"], "牛": ["au4", "ngau4"], "硬": ["aang6", "ngaang6"],
  "吳": ["m4", "ng4"], "悟": ["m6", "ng6"], "午": ["m5", "ng5"],
  "伍": ["m5", "ng5"], "五": ["m5", "ng5"], "我": ["o5", "ngo5"],
};

/** Apply literary readings to a jyutping string aligned with chars. */
export function applyLiteraryJyutping(chars: string, jyutping: string): string {
  const cleanChars = String(chars || "").replace(
    /[\s，。？！、；：,.?!;:()（）「」『』"'’‘·\-—/…]/g,
    "",
  );
  const syllables = String(jyutping || "")
    .replace(/[¹²³⁴⁵⁶]/g, (d) => "123456"["¹²³⁴⁵⁶".indexOf(d)] ?? d)
    .split(/\s+/)
    .filter(Boolean);
  if (!cleanChars || syllables.length !== cleanChars.length) {
    return jyutping;
  }
  // Word-level overrides first (longest match), then characters.
  const out = syllables.slice();
  const covered = new Array<boolean>(cleanChars.length).fill(false);
  for (let len = Math.min(6, cleanChars.length); len >= 2; len--) {
    for (let i = 0; i + len <= cleanChars.length; i++) {
      if (covered.slice(i, i + len).some(Boolean)) continue;
      const word = cleanChars.slice(i, i + len);
      const reading = LITERARY_WORD_JYUTPING[word];
      if (!reading) continue;
      const parts = reading.split(/\s+/);
      if (parts.length !== len) continue;
      for (let j = 0; j < len; j++) {
        out[i + j] = parts[j] ?? out[i + j] ?? "";
        covered[i + j] = true;
      }
    }
  }
  for (let i = 0; i < cleanChars.length; i++) {
    if (covered[i]) continue;
    const pair = LITERARY_CHAR_JYUTPING[cleanChars[i] ?? ""];
    if (pair && out[i] === pair[0]) out[i] = pair[1];
  }
  const sup = (s: string) =>
    s.replace(/([A-Za-z])([1-6])(?![0-9])/g, (_m, letter: string, tone: string) =>
      letter + ("¹²³⁴⁵⁶"[Number(tone) - 1] ?? tone),
    );
  return out.map(sup).join(" ");
}

/* ================= Expression table =================
 * Multi-word segments consulted before any dictionary lookup:
 * Cantonese idioms, colloquial compounds and lyric phrases whose
 * meaning is not the sum of their characters. [chars, en, fr, zh]
 * where zh is the written-Chinese rendering. */
export const EXPRESSIONS: [string, string, string, string][] = [
  ["銀幕上", "on the screen", "à l'écran", "銀幕上"],
  ["銀幕", "screen", "écran", "銀幕"],
  ["那對伴侶", "that couple", "ce couple", "那對伴侶"],
  ["那對", "that pair", "ce couple", "那對"],
  ["伴侶", "couple", "couple", "伴侶"],
  /* General lyric vocabulary (2027-01-02): when the NMT backend
     is unavailable the improved-rules fallback must still read
     as language, not word-by-word fragments ("pair couple",
     "no meat" for 肉痛). Constituent words and reusable
     phrases only — whole diagnostic lines are never memorised
     here, so the ≥4/5 [NMT]/[TRANSLATION_MEMORY] criterion
     stays honest. */
  ["幾經", "time and again", "maintes fois", "幾經"],
  ["給愛情愚弄", "fooled by love", "trompé par l'amour", "被愛情愚弄"],
  ["被愛情愚弄", "fooled by love", "trompé par l'amour", "被愛情愚弄"],
  ["愛情", "love", "l'amour", "愛情"],
  ["愚弄", "fool", "tromper", "愚弄"],
  ["給你", "give you", "te donner", "給你"],
  ["給我", "give me", "me donner", "給我"],
  ["橋段俗套", "cliché scene", "scène cliché", "橋段俗套"],
  ["橋段", "scene", "scène", "橋段"],
  ["俗套", "cliché", "cliché", "俗套"],
  ["我都", "I too", "moi aussi", "我也"],
  ["眼淚暗湧", "tears well up", "les larmes montent", "眼淚暗湧"],
  ["暗湧", "well up", "monter", "暗湧"],
  ["幼嫩", "young and tender", "jeune et tendre", "幼嫩"],
  ["小童", "child", "enfant", "小童"],
  ["成熟", "mature", "mature", "成熟"],
  ["像我已是", "as I now am", "tel que je suis devenu", "像我如今已是"],
  ["觀眾", "a spectator", "spectateur", "觀眾"],
  ["那一雙主角", "those two protagonists", "ces deux protagonistes", "那一雙主角"],
  ["一雙", "a pair", "une paire", "一雙"],
  ["主角", "protagonists", "protagonistes", "主角"],
  ["無緣而肉痛", "not meant to be together, and it hurts", "pas faits l'un pour l'autre, et ça fait mal", "無緣而心痛"],
  ["無緣", "not meant to be together", "pas faits l'un pour l'autre", "無緣"],
  ["肉痛", "heartache", "serrement de cœur", "心痛"],
  ["再重逢", "then meet again", "puis se retrouver", "再重逢"],
  ["後悔沒有作用", "regret does no good", "le regret ne sert à rien", "後悔沒有作用"],
  ["沒有作用", "is useless", "ne sert à rien", "沒有作用"],
  ["作用", "use", "utilité", "作用"],
  ["何時", "when", "quand", "何時"],
  ["熱血的初戀", "passionate first love", "premier amour passionné", "熱血的初戀"],
  ["熱血", "passionate", "passionné", "熱血"],
  ["已凍", "already frozen", "déjà gelé", "已凍"],
  ["也凍", "frozen too", "gelé aussi", "也凍"],
  ["活躍的花火", "lively sparks", "étincelles vives", "活躍的花火"],
  ["活躍", "lively", "vif", "活躍"],
  ["花火", "sparks", "étincelles", "花火"],
  ["凍", "frozen", "gelé", "凍"],
  ["冷風憂憂郁郁心裏吹", "a cold wind blows sorrowfully through my heart", "un vent froid souffle tristement dans mon cœur", "冷風憂傷地吹進心裏"],
  ["冷風憂憂鬱鬱心裏吹", "a cold wind blows sorrowfully through my heart", "un vent froid souffle tristement dans mon cœur", "冷風憂傷地吹進心裏"],
  ["憂憂郁郁", "sorrowfully", "tristement", "憂傷地"],
  ["憂憂鬱鬱", "sorrowfully", "tristement", "憂傷地"],
  ["冷風", "cold wind", "vent froid", "冷風"],
  ["心裏", "in my heart", "dans mon cœur", "心裏"],
  ["心裡", "in my heart", "dans mon cœur", "心裏"],
  ["心中", "in my heart", "dans mon cœur", "心中"],
  ["心入面", "in my heart", "dans mon cœur", "心裏"],
  ["冷風憂鬱心吹", "a cold wind blows mournfully through my heart", "un vent froid souffle tristement dans mon cœur", "冷風憂傷地吹進心裏"],
  ["憂鬱心", "a sorrowful heart", "un cœur mélancolique", "憂鬱的心"],
  ["憂鬱", "melancholy", "mélancolie", "憂鬱"],
  ["憂郁", "melancholy", "mélancolie", "憂鬱"],
  ["淒淒", "desolate and mournful", "désolé et triste", "淒涼"],
  ["細雨", "fine rain", "pluie fine", "細雨"],
  ["相隨", "follow one another", "se suivre l'un l'autre", "相隨"],
  ["前事", "what happened before", "les choses du passé", "前事"],
  ["決絕", "resolute and final", "résolu et définitif", "決絕"],
  ["唏噓", "sigh with regret", "soupirer de regret", "唏噓"],
  ["苦水", "bitterness poured out", "amertume déversée", "苦水"],
  ["空虛", "empty inside", "vide au-dedans", "空虛"],
  ["期許", "hope and expectation", "espoir et attente", "期許"],
  ["傷悲", "grief", "chagrin", "傷悲"],
  ["抽離", "pull away / detach oneself", "se détacher", "抽離"],
  ["流連", "linger, reluctant to leave", "s'attarder, sans vouloir partir", "流連"],
  ["景緻", "scenery", "paysage", "景緻"],
  ["景致", "scenery", "paysage", "景緻"],
  ["癡情", "devoted, infatuated love", "amour éperdu et fidèle", "癡情"],
  ["痴情", "devoted, infatuated love", "amour éperdu et fidèle", "癡情"],
  ["刻我心扉", "engraved on my heart", "gravé dans mon cœur", "刻在我心扉"],
  ["心扉", "the depths of my heart", "le fond de mon cœur", "心扉"],
  ["寵溺", "dote on, pamper with love", "choyer avec amour", "寵溺"],
  ["卑微", "humble and lowly", "humble et modeste", "卑微"],
  ["犧牲", "sacrifice", "sacrifice", "犧牲"],
  ["分離", "separation, parting", "séparation", "分離"],
  ["新奇", "novel and strange", "nouveau et étrange", "新奇"],
  /* Lyric lines supplied by Lam (2026-12-31 extract) whose meaning
     is not compositional, plus their reusable constituent segments
     so variants compose instead of falling back word by word. */
  ["淒淒的細雨相隨", "the dreary fine rain keeps following me", "la pluie fine et désolée me suit sans relâche", "淒涼的細雨一直跟隨着我"],
  ["前事遠去你也決絕別去", "the past has drifted far away, and you, too, have resolutely left me", "le passé s'est éloigné, et toi aussi, tu as tourné les talons pour de bon", "往事遠去，你也決絕地離開了我"],
  ["就留唏噓", "all that remains is a sigh of regret", "il ne reste qu'un soupir de regret", "只剩下唏噓"],
  ["共你諾言現全是苦水", "the promises I made with you are now nothing but bitterness", "les promesses échangées avec toi ne sont plus qu'amertume", "與你的諾言如今全是苦水"],
  ["還在盼望愛被期許", "I still hope that love will be granted to me", "j'espère encore que l'amour me sera accordé", "還在盼望愛能被期許"],
  ["痛意一堆", "a heap of pain", "un monceau de douleur", "一堆痛意"],
  ["我愛到日夜回頭看過去", "I loved so much that day and night I look back on the past", "j'ai tant aimé que jour et nuit, je me retourne sur le passé", "我愛得日夜回頭看過去"],
  ["痛苦哭泣", "in pain, I weep", "dans la douleur, je pleure", "痛苦地哭泣"],
  ["身心都破碎可知", "body and heart alike are shattered — do you know?", "corps et cœur sont brisés, le sais-tu ?", "身心都破碎了，你可知道？"],
  ["在遺憾進進退退幻想奢想", "I waver back and forth in regret, lost in extravagant fantasies", "je vais et viens dans le regret, à la dérive dans des fantasmes insensés", "在遺憾中進進退退，幻想奢想"],
  ["又再見你溫馨再追", "seeing you again, I chase that warmth once more", "te revoir, et je cours de nouveau après cette chaleur", "再次見你，又追逐那份溫馨"],
  ["才知寵溺你愛很卑微", "only then did I know: doting on you, my love was so humble", "alors seulement j'ai compris : à te choyer, mon amour était si humble", "才知道寵溺你，我的愛很卑微"],
  ["我不惜犧牲一切愛你最終分離", "I spared nothing, sacrificing everything to love you, yet in the end we parted", "je n'ai rien épargné, tout sacrifié pour t'aimer, et pourtant nous nous sommes séparés", "我不惜犧牲一切愛你，最終還是分離"],
  ["這一刻的你愛他新奇", "at this moment, you love him, and it all feels so new to you", "toi, en cet instant, tu l'aimes, et tout te semble nouveau", "這一刻的你愛他，一切都那麼新奇"],
  ["我困在了傷悲", "I am trapped in grief", "le chagrin m'enferme et je ne peux pas en sortir", "我被困在傷悲之中"],
  ["日與夜痛心想你", "day and night, my heart aches as I think of you", "jour et nuit, le cœur serré, je pense à toi", "日與夜，痛心地想你"],
  ["怎能抽離", "how can I pull myself away?", "comment puis-je m'en détacher ?", "怎能抽離？"],
  ["你一點一點成記憶", "bit by bit, you become a memory", "peu à peu, tu deviens un souvenir", "你一點一點成為記憶"],
  ["流連在傷感景緻氣味", "I linger amid the scent of a sorrowful landscape", "je m'attarde dans le parfum d'un paysage de tristesse", "流連在傷感景緻的氣味中"],
  ["癡情才心死", "so devoted, my heart at last dies", "à force d'aimer éperdument, mon cœur meurt", "癡情至深，心才死去"],
  ["愛上你諾言現全是苦水", "having fallen in love with you, our promises are now nothing but bitterness", "t'aimer a fait de nos promesses une pure amertume", "愛上你之後，諾言如今全是苦水"],
  ["遠去", "drift far away", "s'éloigner au loin", "遠去"],
  ["別去", "leave for good", "partir pour de bon", "決絕離去"],
  ["現全是", "now are nothing but", "ne sont plus que", "如今全是"],
  ["盼望", "hope for", "espérer", "盼望"],
  ["被期許", "be granted as hoped", "être accordé comme espéré", "被期許"],
  ["痛意", "pain", "douleur", "痛意"],
  ["一堆", "a heap of", "un monceau de", "一堆"],
  ["日夜", "day and night", "jour et nuit", "日夜"],
  ["回頭看", "look back on", "se retourner sur", "回頭看"],
  ["過去", "the past", "le passé", "過去"],
  ["哭泣", "weep", "pleurer", "哭泣"],
  ["身心", "body and heart", "corps et cœur", "身心"],
  ["破碎", "shattered", "brisé", "破碎"],
  ["可知", "do you know", "le sais-tu", "可知道"],
  ["進進退退", "waver back and forth", "aller et venir", "進進退退"],
  ["幻想", "fantasy", "fantasme", "幻想"],
  ["奢想", "extravagant longing", "désir insensé", "奢想"],
  ["再見你", "see you again", "te revoir", "再見你"],
  ["溫馨", "warmth", "chaleur", "溫馨"],
  ["再追", "chase once more", "courir de nouveau après", "再次追逐"],
  ["才知", "only then did I know", "alors seulement j'ai compris", "才知道"],
  ["愛很卑微", "my love was so humble", "mon amour était si humble", "愛很卑微"],
  ["不惜", "spare nothing", "ne rien épargner", "不惜"],
  ["一切", "everything", "tout", "一切"],
  ["最終", "in the end", "en fin de compte", "最終"],
  ["這一刻", "at this moment", "en cet instant", "這一刻"],
  ["愛他", "love him", "l'aimer", "愛他"],
  ["困在", "trapped in", "enfermé dans", "被困在"],
  ["日與夜", "day and night", "jour et nuit", "日與夜"],
  ["痛心", "with an aching heart", "le cœur serré", "痛心"],
  ["怎能", "how can I", "comment puis-je", "怎能"],
  ["傷感", "sorrowful", "de tristesse", "傷感"],
  ["氣味", "scent", "parfum", "氣味"],
  ["心死", "my heart dies", "mon cœur meurt", "心死"],
  ["一點一點", "bit by bit", "peu à peu", "一點一點"],
  ["一點", "a little", "un peu", "一點"],
  ["成記憶", "become a memory", "devenir un souvenir", "成為記憶"],
  ["記憶", "memory", "souvenir", "記憶"],
  ["只因", "only because", "seulement parce que", "只因"],
  ["愛只因", "love, only because", "l'amour, seulement parce que", "愛只因"],
  ["擁有方空虛", "once possessed, feels empty", "une fois possédé, semble vide", "擁有之後才空虛"],
  ["方空虛", "only then feels empty", "alors seulement semble vide", "才覺得空虛"],
  ["我愛你", "I love you", "je t'aime", "我愛你"],
  ["愛你", "love you", "t'aime", "愛你"],
  ["想念你", "miss you", "tu me manques", "想念你"],
  ["掛住你", "miss you", "tu me manques", "牽掛你"],
  ["鍾意你", "like you", "je t'aime bien", "喜歡你"],
  ["唔該晒", "thank you so much", "merci beaucoup", "非常感謝"],
  ["唔該", "please / thank you", "s'il te plaît / merci", "麻煩你 / 謝謝"],
  ["多謝", "thank you", "merci", "謝謝"],
  ["對唔住", "sorry", "pardon", "對不起"],
  ["唔好意思", "excuse me / sorry", "excuse-moi / pardon", "不好意思"],
  ["冇問題", "no problem", "pas de problème", "沒問題"],
  ["冇所謂", "it doesn't matter", "peu importe", "無所謂"],
  ["冇辦法", "there is no way", "il n'y a pas moyen", "沒有辦法"],
  ["點解", "why", "pourquoi", "為什麼"],
  ["點樣", "how", "comment", "怎樣"],
  ["邊度", "where", "où", "哪裡"],
  ["邊個", "who", "qui", "誰"],
  ["幾時", "when", "quand", "什麼時候"],
  ["乜嘢", "what", "quoi", "什麼"],
  ["幾多", "how much / how many", "combien", "多少"],
  ["係唔係", "is it or not", "est-ce que", "是不是"],
  ["有冇", "is there / do you have", "y a-t-il / as-tu", "有沒有"],
  ["可唔可以", "can I / may I", "puis-je", "可不可以"],
  ["得唔得", "is it okay", "d'accord ?", "行不行"],
  ["知唔知", "do you know", "sais-tu", "知不知道"],
  ["記唔記得", "do you remember", "te souviens-tu", "記不記得"],
  ["一齊", "together", "ensemble", "一起"],
  ["一齊行", "walk together", "marcher ensemble", "一起走"],
  ["一輩子", "a whole lifetime", "toute une vie", "一輩子"],
  ["一生一世", "a whole lifetime", "toute une vie", "一生一世"],
  ["一生", "a whole life", "toute une vie", "一生"],
  ["永遠", "forever", "pour toujours", "永遠"],
  ["永恆", "eternal", "éternel", "永恆"],
  ["天長地久", "forever and ever", "pour toujours", "天長地久"],
  ["海枯石爛", "until the seas dry up", "jusqu'à la fin des temps", "海枯石爛"],
  ["山盟海誓", "solemn vows of love", "serments d'amour", "山盟海誓"],
  ["心心相印", "hearts in perfect accord", "cœurs à l'unisson", "心心相印"],
  ["一見鍾情", "love at first sight", "coup de foudre", "一見鍾情"],
  ["念念不忘", "never forget", "ne jamais oublier", "念念不忘"],
  ["刻骨銘心", "etched in my heart", "gravé dans mon cœur", "刻骨銘心"],
  ["朝思暮想", "think of day and night", "penser jour et nuit", "朝思暮想"],
  ["日日夜夜", "day and night", "jour et nuit", "日日夜夜"],
  ["夜夜", "night after night", "nuit après nuit", "夜夜"],
  ["日日", "day after day", "jour après jour", "日日"],
  ["時時刻刻", "every moment", "à chaque instant", "時時刻刻"],
  ["無時無刻", "every moment", "à chaque instant", "無時無刻"],
  ["隨時隨地", "anytime, anywhere", "à tout moment, partout", "隨時隨地"],
  ["天涯海角", "to the ends of the earth", "au bout du monde", "天涯海角"],
  ["四海為家", "at home everywhere", "chez soi partout", "四海為家"],
  ["風雨同路", "through wind and rain together", "ensemble dans la tempête", "風雨同路"],
  ["風吹雨打", "battered by wind and rain", "battu par le vent et la pluie", "風吹雨打"],
  ["風花雪月", "romance and moonlight", "romance et clair de lune", "風花雪月"],
  ["花好月圓", "perfect happiness", "bonheur parfait", "花好月圓"],
  ["月亮代表我的心", "the moon represents my heart", "la lune représente mon cœur", "月亮代表我的心"],
  ["眼淚", "tears", "larmes", "眼淚"],
  ["流淚", "shed tears", "verser des larmes", "流淚"],
  ["微笑", "smile", "sourire", "微笑"],
  ["笑容", "smiling face", "sourire", "笑容"],
  ["擁抱", "embrace", "étreinte", "擁抱"],
  ["親吻", "kiss", "baiser", "親吻"],
  ["心跳", "heartbeat", "battement de cœur", "心跳"],
  ["夢想", "dream", "rêve", "夢想"],
  ["夢裏", "in dreams", "en rêve", "夢裏"],
  ["夢中", "in a dream", "en rêve", "夢中"],
  ["回憶", "memories", "souvenirs", "回憶"],
  ["往事", "the past", "le passé", "往事"],
  ["歲月", "the years", "les années", "歲月"],
  ["時光", "time", "le temps", "時光"],
  ["青春", "youth", "jeunesse", "青春"],
  ["孤單", "lonely", "seul", "孤單"],
  ["寂寞", "lonely", "solitaire", "寂寞"],
  ["幸福", "happiness", "bonheur", "幸福"],
  ["快樂", "happy", "heureux", "快樂"],
  ["悲傷", "sorrow", "tristesse", "悲傷"],
  ["痛苦", "pain", "douleur", "痛苦"],
  ["傷心", "heartbroken", "le cœur brisé", "傷心"],
  ["開心", "happy", "content", "開心"],
  ["放心", "rest assured", "sois tranquille", "放心"],
  ["擔心", "worry", "s'inquiéter", "擔心"],
  ["關心", "care about", "se soucier de", "關心"],
  ["真心", "sincere heart", "cœur sincère", "真心"],
  ["真愛", "true love", "amour véritable", "真愛"],
  ["深情", "deep love", "amour profond", "深情"],
  ["痴心", "infatuated heart", "cœur épris", "痴心"],
  ["相愛", "love each other", "s'aimer", "相愛"],
  ["相遇", "meet", "se rencontrer", "相遇"],
  ["重逢", "meet again", "se retrouver", "重逢"],
  ["離別", "parting", "séparation", "離別"],
  ["告別", "say goodbye", "dire adieu", "告別"],
  ["分手", "break up", "se séparer", "分手"],
  ["珍惜", "cherish", "chérir", "珍惜"],
  ["守護", "guard / protect", "protéger", "守護"],
  ["陪伴", "keep company", "accompagner", "陪伴"],
  ["等待", "wait", "attendre", "等待"],
  ["等候", "wait", "attendre", "等候"],
  ["尋找", "search for", "chercher", "尋找"],
  ["失去", "lose", "perdre", "失去"],
  ["擁有", "possess", "posséder", "擁有"],
  ["放棄", "give up", "abandonner", "放棄"],
  ["堅持", "persist", "persister", "堅持"],
  ["相信", "believe", "croire", "相信"],
  ["明白", "understand", "comprendre", "明白"],
  ["懂得", "know how to", "savoir", "懂得"],
  ["願意", "be willing", "être prêt à", "願意"],
  ["命運", "fate", "destin", "命運"],
  ["緣分", "destined affinity", "affinité destinée", "緣分"],
  ["緣份", "destined affinity", "affinité destinée", "緣分"],
  ["世界", "world", "monde", "世界"],
  ["人生", "life", "la vie", "人生"],
  ["自由", "freedom", "liberté", "自由"],
  ["希望", "hope", "espoir", "希望"],
  ["失望", "disappointed", "déçu", "失望"],
  ["絕望", "despair", "désespoir", "絕望"],
  ["勇氣", "courage", "courage", "勇氣"],
  ["力量", "strength", "force", "力量"],
  ["溫暖", "warmth", "chaleur", "溫暖"],
  ["溫柔", "gentle", "doux", "溫柔"],
  ["美麗", "beautiful", "beau", "美麗"],
  ["漂亮", "pretty", "joli", "漂亮"],
  ["可愛", "lovely", "adorable", "可愛"],
  ["動人", "moving / touching", "émouvant", "動人"],
  ["感動", "moved / touched", "ému", "感動"],
  ["難忘", "unforgettable", "inoubliable", "難忘"],
  ["難過", "sad", "triste", "難過"],
  ["難受", "unbearable / upset", "pénible", "難受"],
  ["後悔", "regret", "regretter", "後悔"],
  ["遺憾", "regret", "regret", "遺憾"],
  ["無奈", "helpless", "impuissant", "無奈"],
  ["無悔", "no regrets", "sans regret", "無悔"],
  ["無怨無悔", "without complaint or regret", "sans plainte ni regret", "無怨無悔"],
  ["心甘情願", "willingly", "de bon cœur", "心甘情願"],
  ["情不自禁", "cannot help oneself", "ne pas pouvoir s'empêcher", "情不自禁"],
  ["身不由己", "beyond one's control", "malgré soi", "身不由己"],
  ["不知不覺", "unconsciously", "sans s'en rendre compte", "不知不覺"],
  ["不知所措", "at a loss", "désemparé", "不知所措"],
  ["無可奈何", "helpless", "sans recours", "無可奈何"],
  ["無能為力", "powerless", "impuissant", "無能為力"],
  ["無言以對", "speechless", "sans voix", "無言以對"],
  ["默默", "silently", "silencieusement", "默默地"],
  ["靜靜", "quietly", "tranquillement", "靜靜地"],
  ["輕輕", "gently", "doucement", "輕輕地"],
  ["深深", "deeply", "profondément", "深深地"],
  ["慢慢", "slowly", "lentement", "慢慢地"],
  ["漸漸", "gradually", "peu à peu", "漸漸地"],
  ["匆匆", "hurriedly", "à la hâte", "匆匆地"],
  ["茫茫", "vast and boundless", "vaste et sans fin", "茫茫"],
  ["漫漫", "long and endless", "long et sans fin", "漫漫"],
  ["遙遙", "far away", "au loin", "遙遙"],
  ["依依", "reluctant to part", "à regret", "依依"],
  ["依依不捨", "reluctant to part", "ne pas vouloir se quitter", "依依不捨"],
  ["戀戀不捨", "reluctant to part", "ne pas vouloir se quitter", "戀戀不捨"],
  ["捨不得", "cannot bear to part", "ne pas pouvoir se résoudre à quitter", "捨不得"],
  ["放不下", "cannot let go", "ne pas pouvoir lâcher", "放不下"],
  ["忘不了", "cannot forget", "ne pas pouvoir oublier", "忘不了"],
  ["忘記", "forget", "oublier", "忘記"],
  ["記得", "remember", "se souvenir", "記得"],
  ["想起", "recall", "se rappeler", "想起"],
  ["想念", "miss / long for", "penser à avec nostalgie", "想念"],
  ["思念", "long for", "nostalgie", "思念"],
  ["牽掛", "be concerned about", "se soucier de", "牽掛"],
  ["掛念", "miss / worry about", "penser à", "掛念"],
  ["身邊", "by my side", "à mes côtés", "身邊"],
  ["眼前", "before my eyes", "devant mes yeux", "眼前"],
  ["面前", "in front of", "devant", "面前"],
  ["背後", "behind", "derrière", "背後"],
  ["遠方", "far away", "au loin", "遠方"],
  ["遠處", "in the distance", "au loin", "遠處"],
  ["天邊", "the horizon", "l'horizon", "天邊"],
  ["天上", "in the sky", "dans le ciel", "天上"],
  ["人間", "the human world", "le monde des hommes", "人間"],
  ["紅塵", "the mortal world", "le monde mortel", "紅塵"],
  ["江湖", "the wide world", "le vaste monde", "江湖"],
  ["故鄉", "hometown", "ville natale", "故鄉"],
  ["家鄉", "hometown", "ville natale", "家鄉"],
  ["歸途", "the way home", "le chemin du retour", "歸途"],
  ["回來", "come back", "revenir", "回來"],
  ["返嚟", "come back", "revenir", "回來"],
  ["回去", "go back", "retourner", "回去"],
  ["離開", "leave", "quitter", "離開"],
  ["走開", "go away", "s'en aller", "走開"],
  ["留下", "stay / leave behind", "rester", "留下"],
  ["留低", "stay behind", "rester", "留下"],
  ["開始", "begin", "commencer", "開始"],
  ["結束", "end", "finir", "結束"],
  ["繼續", "continue", "continuer", "繼續"],
  ["停止", "stop", "arrêter", "停止"],
  ["改變", "change", "changer", "改變"],
  ["不變", "unchanging", "inchangé", "不變"],
  ["依然", "still", "toujours", "依然"],
  ["仍然", "still", "encore", "仍然"],
  ["已經", "already", "déjà", "已經"],
  ["曾經", "once", "autrefois", "曾經"],
  ["從前", "in the past", "autrefois", "從前"],
  ["以後", "afterwards", "plus tard", "以後"],
  ["以前", "before", "avant", "以前"],
  ["將來", "in the future", "à l'avenir", "將來"],
  ["未來", "future", "avenir", "未來"],
  ["現在", "now", "maintenant", "現在"],
  ["而家", "now", "maintenant", "現在"],
  ["依家", "now", "maintenant", "現在"],
  ["今日", "today", "aujourd'hui", "今天"],
  ["聽日", "tomorrow", "demain", "明天"],
  ["明日", "tomorrow", "demain", "明天"],
  ["尋日", "yesterday", "hier", "昨天"],
  ["昨日", "yesterday", "hier", "昨天"],
  ["今晚", "tonight", "ce soir", "今晚"],
  ["明晚", "tomorrow night", "demain soir", "明晚"],
  ["夜晚", "night", "nuit", "夜晚"],
  ["深夜", "late at night", "au cœur de la nuit", "深夜"],
  ["午夜", "midnight", "minuit", "午夜"],
  ["黃昏", "dusk", "crépuscule", "黃昏"],
  ["黎明", "dawn", "aube", "黎明"],
  ["清晨", "early morning", "petit matin", "清晨"],
  ["朝早", "morning", "matin", "早上"],
  ["月光", "moonlight", "clair de lune", "月光"],
  ["星光", "starlight", "lumière des étoiles", "星光"],
  ["陽光", "sunlight", "soleil", "陽光"],
  ["雨中", "in the rain", "sous la pluie", "雨中"],
  ["風中", "in the wind", "dans le vent", "風中"],
  ["雪中", "in the snow", "dans la neige", "雪中"],
  ["落雨", "rain", "pleuvoir", "下雨"],
  ["落雪", "snow", "neiger", "下雪"],
  ["打風", "typhoon", "typhon", "颱風"],
  ["天氣", "weather", "temps", "天氣"],
  ["季節", "season", "saison", "季節"],
  ["春天", "spring", "printemps", "春天"],
  ["夏天", "summer", "été", "夏天"],
  ["秋天", "autumn", "automne", "秋天"],
  ["冬天", "winter", "hiver", "冬天"],
  ["花開", "flowers bloom", "les fleurs s'ouvrent", "花開"],
  ["花落", "flowers fall", "les fleurs tombent", "花落"],
  ["葉落", "leaves fall", "les feuilles tombent", "葉落"],
  ["流水", "flowing water", "eau qui coule", "流水"],
  ["大海", "the sea", "la mer", "大海"],
  ["海洋", "ocean", "océan", "海洋"],
  ["天空", "sky", "ciel", "天空"],
  ["雲朵", "clouds", "nuages", "雲朵"],
  ["彩虹", "rainbow", "arc-en-ciel", "彩虹"],
  ["星星", "stars", "étoiles", "星星"],
  ["月亮", "moon", "lune", "月亮"],
  ["太陽", "sun", "soleil", "太陽"],
  ["影子", "shadow", "ombre", "影子"],
  ["聲音", "voice / sound", "voix", "聲音"],
  ["歌聲", "singing", "chant", "歌聲"],
  ["笑聲", "laughter", "rire", "笑聲"],
  ["哭聲", "crying", "pleurs", "哭聲"],
  ["呼吸", "breath", "souffle", "呼吸"],
  ["靈魂", "soul", "âme", "靈魂"],
  ["生命", "life", "vie", "生命"],
  ["死亡", "death", "mort", "死亡"],
  ["活著", "alive", "vivant", "活著"],
  ["存在", "exist", "exister", "存在"],
  ["消失", "disappear", "disparaître", "消失"],
  ["出現", "appear", "apparaître", "出現"],
  ["看見", "see", "voir", "看見"],
  ["聽見", "hear", "entendre", "聽見"],
  ["感覺", "feel", "ressentir", "感覺"],
  ["覺得", "feel / think", "trouver", "覺得"],
  ["知道", "know", "savoir", "知道"],
  ["沒有", "there is no / have not", "il n'y a pas", "沒有"],
  ["未曾", "never yet", "jamais encore", "未曾"],
  ["從未", "never", "jamais", "從未"],
  ["從來", "always / ever", "toujours", "從來"],
  ["從來都", "always", "toujours", "從來都"],
  ["一直", "all along", "depuis toujours", "一直"],
  ["一直都", "always", "toujours", "一直都"],
  ["只有", "only", "seulement", "只有"],
  ["淨係", "only", "seulement", "只是"],
  ["不過", "however", "cependant", "不過"],
  ["但是", "but", "mais", "但是"],
  ["雖然", "although", "bien que", "雖然"],
  ["如果", "if", "si", "如果"],
  ["因為", "because", "parce que", "因為"],
  ["所以", "therefore", "donc", "所以"],
  ["然後", "then", "ensuite", "然後"],
  ["後來", "later", "plus tard", "後來"],
  ["原來", "it turns out", "en fait", "原來"],
  ["忽然", "suddenly", "soudain", "忽然"],
  ["突然", "suddenly", "soudain", "突然"],
  ["終於", "finally", "enfin", "終於"],
  ["到底", "after all", "au fond", "到底"],
  ["究竟", "after all", "au juste", "究竟"],
  ["也許", "perhaps", "peut-être", "也許"],
  ["或者", "or / perhaps", "ou / peut-être", "或者"],
  ["可能", "possibly", "peut-être", "可能"],
  ["一定", "certainly", "certainement", "一定"],
  ["肯定", "certainly", "sûrement", "肯定"],
  ["應該", "should", "devrait", "應該"],
  ["必須", "must", "devoir", "必須"],
  ["需要", "need", "avoir besoin de", "需要"],
  ["想要", "want", "vouloir", "想要"],
  ["喜歡", "like", "aimer", "喜歡"],
  ["鍾意", "like", "aimer", "喜歡"],
  ["討厭", "dislike", "détester", "討厭"],
  ["害怕", "afraid", "avoir peur", "害怕"],
  ["驚", "afraid", "avoir peur", "怕"],
  ["希望你", "hope you", "j'espère que tu", "希望你"],
  ["祝福", "blessing", "bénédiction", "祝福"],
  ["祈禱", "pray", "prier", "祈禱"],
  ["許願", "make a wish", "faire un vœu", "許願"],
  ["願望", "wish", "vœu", "願望"],
  ["心願", "heart's wish", "vœu du cœur", "心願"],
  ["諾言", "promise", "promesse", "諾言"],
  ["承諾", "promise", "promesse", "承諾"],
  ["誓言", "oath", "serment", "誓言"],
  ["約定", "agreement / promise", "promesse", "約定"],
  ["相約", "meet by appointment", "se donner rendez-vous", "相約"],
  ["相伴", "keep each other company", "s'accompagner", "相伴"],
  ["相守", "stay together", "rester ensemble", "相守"],
  ["相知", "know each other", "se connaître", "相知"],
  ["相識", "know each other", "se connaître", "相識"],
  ["相思", "lovesickness", "mal d'amour", "相思"],
  ["單思", "unrequited love", "amour non partagé", "單相思"],
  ["暗戀", "secret love", "amour secret", "暗戀"],
  ["初戀", "first love", "premier amour", "初戀"],
  ["熱戀", "passionate love", "amour passionné", "熱戀"],
  ["戀人", "lover", "amoureux", "戀人"],
  ["情人", "lover", "amant", "情人"],
  ["愛人", "lover / spouse", "bien-aimé", "愛人"],
  ["朋友", "friend", "ami", "朋友"],
  ["知己", "close friend", "ami intime", "知己"],
  ["家人", "family", "famille", "家人"],
  ["親人", "loved ones", "proches", "親人"],
  ["母親", "mother", "mère", "母親"],
  ["父親", "father", "père", "父親"],
  ["媽媽", "mum", "maman", "媽媽"],
  ["爸爸", "dad", "papa", "爸爸"],
  ["孩子", "child", "enfant", "孩子"],
  ["少年", "youth", "jeune homme", "少年"],
  ["少女", "young girl", "jeune fille", "少女"],
  ["姑娘", "young woman", "jeune femme", "姑娘"],
  ["先生", "Mr / sir", "monsieur", "先生"],
  ["小姐", "Miss", "mademoiselle", "小姐"],
  ["太太", "Mrs / wife", "madame", "太太"],
  ["食飯", "eat a meal", "manger", "吃飯"],
  ["飲茶", "yum cha", "prendre le thé", "喝茶"],
  ["飲酒", "drink wine", "boire du vin", "喝酒"],
  ["醉", "drunk", "ivre", "醉"],
  ["夢醒", "wake from a dream", "se réveiller d'un rêve", "夢醒"],
  ["醒來", "wake up", "se réveiller", "醒來"],
  ["瞓覺", "sleep", "dormir", "睡覺"],
  ["睡覺", "sleep", "dormir", "睡覺"],
  ["失眠", "insomnia", "insomnie", "失眠"],
  ["入睡", "fall asleep", "s'endormir", "入睡"],
  ["閉上眼睛", "close my eyes", "fermer les yeux", "閉上眼睛"],
  ["睜開眼睛", "open my eyes", "ouvrir les yeux", "睜開眼睛"],
  ["抬頭", "raise my head", "lever la tête", "抬頭"],
  ["低頭", "lower my head", "baisser la tête", "低頭"],
  ["回頭", "turn back", "se retourner", "回頭"],
  ["轉身", "turn around", "se retourner", "轉身"],
  ["伸手", "reach out a hand", "tendre la main", "伸手"],
  ["牽手", "hold hands", "se tenir la main", "牽手"],
  ["放手", "let go", "lâcher prise", "放手"],
  ["握手", "shake hands", "serrer la main", "握手"],
  ["揮手", "wave", "faire signe de la main", "揮手"],
  ["招手", "beckon", "faire signe", "招手"],
  ["點頭", "nod", "hocher la tête", "點頭"],
  ["搖頭", "shake my head", "secouer la tête", "搖頭"],
];

export const EXPRESSION_MAP: Record<string, [string, string, string]> = {};
for (const [chars, en, fr, zh] of EXPRESSIONS) {
  if (!EXPRESSION_MAP[chars]) EXPRESSION_MAP[chars] = [en, fr, zh];
}
export const EXPRESSION_MAX_LEN = Math.max(
  ...EXPRESSIONS.map(([chars]) => chars.length),
);

/* Cantonese function words: grammar, not dictionary glosses.
 * [type, en, fr, zh] */
export const FUNCTION_WORDS: Record<string, [string, string, string, string]> = {
  "我": ["pronoun", "I", "je", "我"], "你": ["pronoun", "you", "tu", "你"],
  "佢": ["pronoun", "he/she", "il/elle", "他"], "他": ["pronoun", "he", "il", "他"],
  "她": ["pronoun", "she", "elle", "她"], "我哋": ["pronoun", "we", "nous", "我們"],
  "你哋": ["pronoun", "you", "vous", "你們"], "佢哋": ["pronoun", "they", "ils", "他們"],
  "我們": ["pronoun", "we", "nous", "我們"], "你們": ["pronoun", "you", "vous", "你們"],
  "他們": ["pronoun", "they", "ils", "他們"], "她們": ["pronoun", "they", "elles", "她們"],
  "自己": ["pronoun", "oneself", "soi-même", "自己"],
  "大家": ["pronoun", "everyone", "tout le monde", "大家"],
  "人哋": ["pronoun", "others", "les autres", "別人"],
  "呢個": ["demonstrative", "this", "ceci", "這個"],
  "嗰個": ["demonstrative", "that", "cela", "那個"],
  "呢啲": ["demonstrative", "these", "ceux-ci", "這些"],
  "嗰啲": ["demonstrative", "those", "ceux-là", "那些"],
  "唔": ["negation", "not", "ne…pas", "不"], "不": ["negation", "not", "ne…pas", "不"],
  "冇": ["negation-have", "have not / there is no", "ne pas avoir", "沒有"],
  "未": ["negation-yet", "not yet", "pas encore", "還沒"],
  "無": ["negation", "without / no", "sans", "無"],
  "別": ["negation", "do not", "ne…pas", "別"], "莫": ["negation", "do not", "ne…pas", "莫"],
  "咗": ["aspect-past", "", "", "了"], "緊": ["aspect-progressive", "", "", "正在"],
  "過": ["aspect-experiential", "", "", "過"], "住": ["aspect-durative", "", "", "著"],
  "晒": ["aspect-all", "all", "tout", "全"], "完": ["aspect-finish", "finish", "finir", "完"],
  "埋": ["aspect", "", "", ""],
  "啦": ["particle", "", "", ""], "喇": ["particle", "", "", ""],
  "呀": ["particle", "", "", ""], "啊": ["particle", "", "", ""],
  "嘛": ["particle", "", "", ""], "啩": ["particle", "", "", ""],
  "㗎": ["particle", "", "", ""], "囉": ["particle", "", "", ""],
  "喎": ["particle", "", "", ""], "啫": ["particle", "", "", ""],
  "添": ["particle", "also", "aussi", "也"], "呢": ["particle-question", "", "", "呢"],
  "嗎": ["particle-question", "", "", "嗎"], "吧": ["particle", "", "", "吧"],
  "哦": ["particle", "", "", ""], "喔": ["particle", "", "", ""],
  "哇": ["particle", "", "", ""], "嘩": ["particle", "", "", ""],
  "唉": ["particle", "", "", ""], "嗯": ["particle", "", "", ""],
  "會": ["aux-will", "will", "aller", "會"], "想": ["aux-want", "want to", "vouloir", "想"],
  "要": ["aux-want", "want to", "vouloir", "要"],
  "可以": ["aux-can", "can", "pouvoir", "可以"],
  "能夠": ["aux-can", "can", "pouvoir", "能夠"],
  "應該": ["aux-should", "should", "devrait", "應該"],
  "必須": ["aux-must", "must", "devoir", "必須"],
  "敢": ["aux-dare", "dare to", "oser", "敢"],
  "可": ["aux-can", "can", "pouvoir", "可以"],
  "能": ["aux-can", "can", "pouvoir", "能夠"],
  "點": ["question", "how", "comment", "怎樣"],
  "怎樣": ["question", "how", "comment", "怎樣"],
  "如何": ["question", "how", "comment", "如何"],
  "方": ["adverb", "only then", "alors seulement", "才"],
  "肯": ["aux-willing", "be willing to", "être prêt à", "肯"],
  "識": ["aux-know", "know how to", "savoir", "會"],
  "係": ["copula", "is", "est", "是"], "是": ["copula", "is", "est", "是"],
  "喺": ["prep-at", "at / in", "à", "在"], "在": ["prep-at", "at / in", "à", "在"],
  "到": ["prep-to", "to", "à", "到"], "從": ["prep-from", "from", "depuis", "從"],
  "向": ["prep-towards", "towards", "vers", "向"],
  "對": ["prep-for", "for / to", "pour", "對"],
  "同": ["prep-with", "with / and", "avec", "和"],
  "跟": ["prep-with", "with", "avec", "跟"],
  "和": ["conjunction", "and", "et", "和"], "與": ["conjunction", "and", "et", "與"],
  "及": ["conjunction", "and", "et", "及"], "或": ["conjunction", "or", "ou", "或"],
  "俾": ["prep-give", "to / for", "à", "給"], "畀": ["prep-give", "to / for", "à", "給"],
  "給": ["prep-by", "by", "par", "被"], "替": ["prep-for", "for", "pour", "替"],
  "如": ["prep-like", "like", "comme", "如"], "像": ["prep-like", "like", "comme", "像"],
  "而": ["conjunction", "and", "et", "而"],
  "竟": ["adverb", "yet", "pourtant", "竟"], "已": ["adverb", "already", "déjà", "已"],
  "有": ["verb", "have", "avoir", "有"],
  "我都": ["pronoun", "I too", "moi aussi", "我也"],
  "為": ["prep-for", "for", "pour", "為"],
  "嘅": ["possessive", "", "", "的"], "的": ["possessive", "", "", "的"],
  "個": ["classifier", "", "", "個"], "隻": ["classifier", "", "", "隻"],
  "條": ["classifier", "", "", "條"], "張": ["classifier", "", "", "張"],
  "本": ["classifier", "", "", "本"], "件": ["classifier", "", "", "件"],
  "位": ["classifier", "", "", "位"], "種": ["classifier", "", "", "種"],
  "次": ["classifier", "", "", "次"], "啲": ["some", "some", "des", "些"],
  "些": ["some", "some", "des", "些"],
  "都": ["adverb", "also / all", "aussi", "都"],
  "也": ["adverb", "also", "aussi", "也"],
  "任": ["adverb", "no matter how", "peu importe", "任"],
  "裏": ["prep-at", "in", "dans", "裡"], "裡": ["prep-at", "in", "dans", "裡"],
  "上": ["prep-at", "on", "sur", "上"],
  "那": ["demonstrative", "that", "ce", "那"],
  "因": ["conjunction", "because", "parce que", "因為"],
  "了": ["aspect-past", "", "", "了"],
  "家": ["noun", "home", "maison", "家"],
  "力": ["noun", "strength", "force", "力"],
  "美": ["adjective", "beautiful", "beau", "美"],
  "句": ["classifier", "", "", "句"],
  "仲": ["adverb", "still", "encore", "還"], "再": ["adverb", "again", "encore", "再"],
  "又": ["adverb", "again / also", "encore", "又"],
  "就": ["adverb", "then / just", "alors", "就"],
  "先": ["adverb", "first", "d'abord", "先"],
  "只": ["adverb", "only", "seulement", "只"],
  "最": ["adverb-most", "most", "le plus", "最"],
  "更": ["adverb-more", "more", "plus", "更"],
  "好": ["adverb-very", "very", "très", "很"],
  "真": ["adverb", "really", "vraiment", "真"],
  "真係": ["adverb", "really", "vraiment", "真的"],
  "十分": ["adverb-very", "very", "très", "十分"],
  "非常": ["adverb-very", "very", "très", "非常"],
  "特別": ["adverb", "especially", "particulièrement", "特別"],
  "點解": ["question", "why", "pourquoi", "為什麼"],
  "點樣": ["question", "how", "comment", "怎樣"],
  "邊度": ["question", "where", "où", "哪裡"],
  "邊個": ["question", "who", "qui", "誰"],
  "幾時": ["question", "when", "quand", "什麼時候"],
  "乜嘢": ["question", "what", "quoi", "什麼"],
  "幾多": ["question", "how much", "combien", "多少"],
  "一齊": ["adverb", "together", "ensemble", "一起"],
  "一起": ["adverb", "together", "ensemble", "一起"],
  "今日": ["adverb", "today", "aujourd'hui", "今天"],
  "聽日": ["adverb", "tomorrow", "demain", "明天"],
  "明日": ["adverb", "tomorrow", "demain", "明天"],
  "尋日": ["adverb", "yesterday", "hier", "昨天"],
  "昨日": ["adverb", "yesterday", "hier", "昨天"],
  "今晚": ["adverb", "tonight", "ce soir", "今晚"],
  "永遠": ["adverb", "forever", "pour toujours", "永遠"],
};

/* Written-Chinese rendering of colloquial Cantonese words. */
export const WRITTEN_ZH: Record<string, string> = {
  "唔": "不", "冇": "沒有", "係": "是", "嘅": "的", "咗": "了",
  "喺": "在", "佢": "他", "哋": "們", "乜嘢": "什麼", "點解": "為什麼",
  "邊度": "哪裡", "邊個": "誰", "幾時": "什麼時候", "鍾意": "喜歡",
  "睇": "看", "食": "吃", "飲": "喝", "瞓": "睡", "靚": "漂亮",
  "返": "回", "嚟": "來", "俾": "給", "畀": "給", "同": "和",
  "啲": "些", "咁": "這麼", "而家": "現在", "依家": "現在",
  "今日": "今天", "聽日": "明天", "尋日": "昨天", "朝早": "早上",
  "晏晝": "下午", "屋企": "家裡", "返工": "上班", "放工": "下班",
  "唔該": "麻煩你", "多謝": "謝謝", "對唔住": "對不起",
  "冇問題": "沒問題", "搞掂": "搞定", "傾偈": "聊天", "吹水": "聊天",
  "雪櫃": "冰箱", "冷氣": "空調", "士多": "小賣部",
  "士多啤梨": "草莓", "車厘子": "櫻桃", "提子": "葡萄",
  "的士": "出租車", "巴士": "公交車", "銀包": "錢包",
  "背囊": "背包", "人工": "工資", "出糧": "發工資", "散紙": "零錢",
  "攞": "拿", "拎": "拿", "諗": "想", "話": "說", "知": "知道",
  "明": "明白", "識": "會", "起身": "起床", "沖涼": "洗澡",
  "著": "穿", "除": "脫", "影相": "拍照", "行街": "逛街",
  "買嘢": "買東西", "食嘢": "吃東西", "做嘢": "做事",
  "有嘢": "有事", "冇嘢": "沒事", "咩": "什麼", "點": "怎樣",
  "幾耐": "多久", "幾錢": "多少錢", "點行": "怎麼走",
  "點算": "怎麼辦", "估唔到": "想不到", "記住": "記住",
  "話俾我知": "告訴我", "睇住": "看著", "等住": "等著",
  "望住": "望著", "抱住": "抱著", "攬": "抱", "錫": "疼愛",
  "落雨": "下雨", "落雪": "下雪", "打風": "颱風",
  "唔知": "不知道", "唔明": "不明白", "唔好": "不要",
  "唔使": "不用", "唔可以": "不可以", "唔係": "不是",
  "冇有": "沒有", "淨係": "只是", "仲": "還", "緊": "正在",
  "啦": "", "喇": "", "呀": "", "啊": "", "嘛": "", "啩": "",
  "㗎": "", "囉": "", "喎": "", "啫": "",
};

/* French present-tense forms for common lyric verbs:
 * [infinitive, je, tu, il/elle, nous, vous, ils/elles, past participle] */
export const FR_VERBS: Record<string, string[]> = {
  "愛": ["aimer", "aime", "aimes", "aime", "aimons", "aimez", "aiment", "aimé"],
  "鍾意": ["aimer", "aime", "aimes", "aime", "aimons", "aimez", "aiment", "aimé"],
  "喜歡": ["aimer", "aime", "aimes", "aime", "aimons", "aimez", "aiment", "aimé"],
  "想": ["vouloir", "veux", "veux", "veut", "voulons", "voulez", "veulent", "voulu"],
  "要": ["vouloir", "veux", "veux", "veut", "voulons", "voulez", "veulent", "voulu"],
  "知": ["savoir", "sais", "sais", "sait", "savons", "savez", "savent", "su"],
  "知道": ["savoir", "sais", "sais", "sait", "savons", "savez", "savent", "su"],
  "明白": ["comprendre", "comprends", "comprends", "comprend", "comprenons", "comprenez", "comprennent", "compris"],
  "記得": ["se souvenir", "me souviens", "te souviens", "se souvient", "nous souvenons", "vous souvenez", "se souviennent", "souvenu"],
  "忘記": ["oublier", "oublie", "oublies", "oublie", "oublions", "oubliez", "oublient", "oublié"],
  "等": ["attendre", "attends", "attends", "attend", "attendons", "attendez", "attendent", "attendu"],
  "等待": ["attendre", "attends", "attends", "attend", "attendons", "attendez", "attendent", "attendu"],
  "等候": ["attendre", "attends", "attends", "attend", "attendons", "attendez", "attendent", "attendu"],
  "見": ["voir", "vois", "vois", "voit", "voyons", "voyez", "voient", "vu"],
  "看見": ["voir", "vois", "vois", "voit", "voyons", "voyez", "voient", "vu"],
  "睇": ["regarder", "regarde", "regardes", "regarde", "regardons", "regardez", "regardent", "regardé"],
  "看": ["regarder", "regarde", "regardes", "regarde", "regardons", "regardez", "regardent", "regardé"],
  "望": ["regarder", "regarde", "regardes", "regarde", "regardons", "regardez", "regardent", "regardé"],
  "聽": ["entendre", "entends", "entends", "entend", "entendons", "entendez", "entendent", "entendu"],
  "聽見": ["entendre", "entends", "entends", "entend", "entendons", "entendez", "entendent", "entendu"],
  "講": ["dire", "dis", "dis", "dit", "disons", "dites", "disent", "dit"],
  "話": ["dire", "dis", "dis", "dit", "disons", "dites", "disent", "dit"],
  "說": ["dire", "dis", "dis", "dit", "disons", "dites", "disent", "dit"],
  "去": ["aller", "vais", "vas", "va", "allons", "allez", "vont", "allé"],
  "嚟": ["venir", "viens", "viens", "vient", "venons", "venez", "viennent", "venu"],
  "來": ["venir", "viens", "viens", "vient", "venons", "venez", "viennent", "venu"],
  "返": ["rentrer", "rentre", "rentres", "rentre", "rentrons", "rentrez", "rentrent", "rentré"],
  "回": ["rentrer", "rentre", "rentres", "rentre", "rentrons", "rentrez", "rentrent", "rentré"],
  "食": ["manger", "mange", "manges", "mange", "mangeons", "mangez", "mangent", "mangé"],
  "吃": ["manger", "mange", "manges", "mange", "mangeons", "mangez", "mangent", "mangé"],
  "飲": ["boire", "bois", "bois", "boit", "buvons", "buvez", "boivent", "bu"],
  "喝": ["boire", "bois", "bois", "boit", "buvons", "buvez", "boivent", "bu"],
  "瞓": ["dormir", "dors", "dors", "dort", "dormons", "dormez", "dorment", "dormi"],
  "睡": ["dormir", "dors", "dors", "dort", "dormons", "dormez", "dorment", "dormi"],
  "做": ["faire", "fais", "fais", "fait", "faisons", "faites", "font", "fait"],
  "有": ["avoir", "ai", "as", "a", "avons", "avez", "ont", "eu"],
  "係": ["être", "suis", "es", "est", "sommes", "êtes", "sont", "été"],
  "是": ["être", "suis", "es", "est", "sommes", "êtes", "sont", "été"],
  "住": ["habiter", "habite", "habites", "habite", "habitons", "habitez", "habitent", "habité"],
  "唱": ["chanter", "chante", "chantes", "chante", "chantons", "chantez", "chantent", "chanté"],
  "笑": ["rire", "ris", "ris", "rit", "rions", "riez", "rient", "ri"],
  "喊": ["pleurer", "pleure", "pleures", "pleure", "pleurons", "pleurez", "pleurent", "pleuré"],
  "哭": ["pleurer", "pleure", "pleures", "pleure", "pleurons", "pleurez", "pleurent", "pleuré"],
  "夢": ["rêver", "rêve", "rêves", "rêve", "rêvons", "rêvez", "rêvent", "rêvé"],
  "希望": ["espérer", "espère", "espères", "espère", "espérons", "espérez", "espèrent", "espéré"],
  "相信": ["croire", "crois", "crois", "croit", "croyons", "croyez", "croient", "cru"],
  "覺得": ["trouver", "trouve", "trouves", "trouve", "trouvons", "trouvez", "trouvent", "trouvé"],
  "尋找": ["chercher", "cherche", "cherches", "cherche", "cherchons", "cherchez", "cherchent", "cherché"],
  "找": ["chercher", "cherche", "cherches", "cherche", "cherchons", "cherchez", "cherchent", "cherché"],
  "失去": ["perdre", "perds", "perds", "perd", "perdons", "perdez", "perdent", "perdu"],
  "擁有": ["posséder", "possède", "possèdes", "possède", "possédons", "possédez", "possèdent", "possédé"],
  "放棄": ["abandonner", "abandonne", "abandonnes", "abandonne", "abandonnons", "abandonnez", "abandonnent", "abandonné"],
  "珍惜": ["chérir", "chéris", "chéris", "chérit", "chérissons", "chérissez", "chérissent", "chéri"],
  "陪伴": ["accompagner", "accompagne", "accompagnes", "accompagne", "accompagnons", "accompagnez", "accompagnent", "accompagné"],
  "離開": ["quitter", "quitte", "quittes", "quitte", "quittons", "quittez", "quittent", "quitté"],
  "留下": ["rester", "reste", "restes", "reste", "restons", "restez", "restent", "resté"],
  "開始": ["commencer", "commence", "commences", "commence", "commençons", "commencez", "commencent", "commencé"],
  "結束": ["finir", "finis", "finis", "finit", "finissons", "finissez", "finissent", "fini"],
  "繼續": ["continuer", "continue", "continues", "continue", "continuons", "continuez", "continuent", "continué"],
  "停止": ["arrêter", "arrête", "arrêtes", "arrête", "arrêtons", "arrêtez", "arrêtent", "arrêté"],
  "改變": ["changer", "change", "changes", "change", "changeons", "changez", "changent", "changé"],
  "消失": ["disparaître", "disparais", "disparais", "disparaît", "disparaissons", "disparaissez", "disparaissent", "disparu"],
  "出現": ["apparaître", "apparais", "apparais", "apparaît", "apparaissons", "apparaissez", "apparaissent", "apparu"],
  "存在": ["exister", "existe", "existes", "existe", "existons", "existez", "existent", "existé"],
  "活著": ["vivre", "vis", "vis", "vit", "vivons", "vivez", "vivent", "vécu"],
  "呼吸": ["respirer", "respire", "respires", "respire", "respirons", "respirez", "respirent", "respiré"],
  "擁抱": ["étreindre", "étreins", "étreins", "étreint", "étreignons", "étreignez", "étreignent", "étreint"],
  "親吻": ["embrasser", "embrasse", "embrasses", "embrasse", "embrassons", "embrassez", "embrassent", "embrassé"],
  "微笑": ["sourire", "souris", "souris", "sourit", "sourions", "souriez", "sourient", "souri"],
  "擔心": ["s'inquiéter", "m'inquiète", "t'inquiètes", "s'inquiète", "nous inquiétons", "vous inquiétez", "s'inquiètent", "inquiété"],
  "害怕": ["avoir peur", "ai peur", "as peur", "a peur", "avons peur", "avez peur", "ont peur", "eu peur"],
  "討厭": ["détester", "déteste", "détestes", "déteste", "détestons", "détestez", "détestent", "détesté"],
  "後悔": ["regretter", "regrette", "regrettes", "regrette", "regrettons", "regrettez", "regrettent", "regretté"],
  "祈禱": ["prier", "prie", "pries", "prie", "prions", "priez", "prient", "prié"],
  "吹": ["souffler", "souffle", "souffles", "souffle", "soufflons", "soufflez", "soufflent", "soufflé"],
  "飄": ["flotter", "flotte", "flottes", "flotte", "flottons", "flottez", "flottent", "flotté"],
  "落": ["tomber", "tombe", "tombes", "tombe", "tombons", "tombez", "tombent", "tombé"],
  "飛": ["voler", "vole", "voles", "vole", "volons", "volez", "volent", "volé"],
  "走": ["marcher", "marche", "marches", "marche", "marchons", "marchez", "marchent", "marché"],
  "行": ["marcher", "marche", "marches", "marche", "marchons", "marchez", "marchent", "marché"],
  "跑": ["courir", "cours", "cours", "court", "courons", "courez", "courent", "couru"],
  "跳舞": ["danser", "danse", "danses", "danse", "dansons", "dansez", "dansent", "dansé"],
  "寫": ["écrire", "écris", "écris", "écrit", "écrivons", "écrivez", "écrivent", "écrit"],
  "讀": ["lire", "lis", "lis", "lit", "lisons", "lisez", "lisent", "lu"],
  "抱": ["serrer", "serre", "serres", "serre", "serrons", "serrez", "serrent", "serré"],
  "攬": ["serrer", "serre", "serres", "serre", "serrons", "serrez", "serrent", "serré"],
  "吻": ["embrasser", "embrasse", "embrasses", "embrasse", "embrassons", "embrassez", "embrassent", "embrassé"],
  "閃": ["briller", "brille", "brilles", "brille", "brillons", "brillez", "brillent", "brillé"],
  "照": ["briller", "brille", "brilles", "brille", "brillons", "brillez", "brillent", "brillé"],
  "燃": ["brûler", "brûle", "brûles", "brûle", "brûlons", "brûlez", "brûlent", "brûlé"],
  "燒": ["brûler", "brûle", "brûles", "brûle", "brûlons", "brûlez", "brûlent", "brûlé"],
  "流淚": ["pleurer", "pleure", "pleures", "pleure", "pleurons", "pleurez", "pleurent", "pleuré"],
  "想念": ["penser", "pense", "penses", "pense", "pensons", "pensez", "pensent", "pensé"],
  "想起": ["se rappeler", "me rappelle", "te rappelles", "se rappelle", "nous rappelons", "vous rappelez", "se rappellent", "rappelé"],
  "掛住": ["penser", "pense", "penses", "pense", "pensons", "pensez", "pensent", "pensé"],
  "牽掛": ["se soucier", "me soucie", "te soucies", "se soucie", "nous soucions", "vous souciez", "se soucient", "soucié"],
  "守護": ["protéger", "protège", "protèges", "protège", "protégeons", "protégez", "protègent", "protégé"],
  "堅持": ["persister", "persiste", "persistes", "persiste", "persistons", "persistez", "persistent", "persisté"],
  "刻": ["graver", "grave", "graves", "grave", "gravons", "gravez", "gravent", "gravé"],
  "成": ["devenir", "deviens", "deviens", "devient", "devenons", "devenez", "deviennent", "devenu"],
  "犧牲": ["sacrifier", "sacrifie", "sacrifies", "sacrifie", "sacrifions", "sacrifiez", "sacrifient", "sacrifié"],
  "分離": ["se séparer", "me sépare", "te sépares", "se sépare", "nous séparons", "vous séparez", "se séparent", "séparé"],
  "流連": ["s'attarder", "m'attarde", "t'attardes", "s'attarde", "nous attardons", "vous attardez", "s'attardent", "attardé"],
  };

Object.assign(FR_VERBS, {
  "食飯": ["manger", "mange", "manges", "mange", "mangeons", "mangez", "mangent", "mangé"],
  "飲茶": ["prendre le thé", "prends le thé", "prends le thé", "prend le thé", "prenons le thé", "prenez le thé", "prennent le thé", "pris le thé"],
  "瞓覺": ["dormir", "dors", "dors", "dort", "dormons", "dormez", "dorment", "dormi"],
  "睡覺": ["dormir", "dors", "dors", "dort", "dormons", "dormez", "dorment", "dormi"],
  "唱歌": ["chanter", "chante", "chantes", "chante", "chantons", "chantez", "chantent", "chanté"],
  "代表": ["représenter", "représente", "représentes", "représente", "représentons", "représentez", "représentent", "représenté"],
  "相愛": ["s'aimer", "m'aime", "t'aimes", "s'aime", "nous aimons", "vous aimez", "s'aiment", "aimé"],
  "相遇": ["se rencontrer", "me rencontre", "te rencontres", "se rencontre", "nous rencontrons", "vous rencontrez", "se rencontrent", "rencontré"],
  "重逢": ["se retrouver", "me retrouve", "te retrouves", "se retrouve", "nous retrouvons", "vous retrouvez", "se retrouvent", "retrouvé"],
  "分手": ["se séparer", "me sépare", "te sépares", "se sépare", "nous séparons", "vous séparez", "se séparent", "séparé"],
  "告別": ["dire adieu", "dis adieu", "dis adieu", "dit adieu", "disons adieu", "dites adieu", "disent adieu", "dit adieu"],
  "懂得": ["savoir", "sais", "sais", "sait", "savons", "savez", "savent", "su"],
  "祝福": ["bénir", "bénis", "bénis", "bénit", "bénissons", "bénissez", "bénissent", "béni"],
  "許願": ["souhaiter", "souhaite", "souhaites", "souhaite", "souhaitons", "souhaitez", "souhaitent", "souhaité"],
  "回來": ["revenir", "reviens", "reviens", "revient", "revenons", "revenez", "reviennent", "revenu"],
  "返嚟": ["revenir", "reviens", "reviens", "revient", "revenons", "revenez", "reviennent", "revenu"],
  "回去": ["retourner", "retourne", "retournes", "retourne", "retournons", "retournez", "retournent", "retourné"],
  "醒來": ["se réveiller", "me réveille", "te réveilles", "se réveille", "nous réveillons", "vous réveillez", "se réveillent", "réveillé"],
  "牽手": ["tenir la main", "tiens la main", "tiens la main", "tient la main", "tenons la main", "tenez la main", "tiennent la main", "tenu la main"],
  "放手": ["lâcher prise", "lâche prise", "lâches prise", "lâche prise", "lâchons prise", "lâchez prise", "lâchent prise", "lâché prise"],
  "睇戲": ["regarder un film", "regarde un film", "regardes un film", "regarde un film", "regardons un film", "regardez un film", "regardent un film", "regardé un film"],
  "愚弄": ["tromper", "trompe", "trompes", "trompe", "trompons", "trompez", "trompent", "trompé"],
});

/* English verb forms: [base, past, third person, -ing] */
export const EN_VERBS: Record<string, string[]> = {
  "愛": ["love", "loved", "loves", "loving", "loved"], "鍾意": ["like", "liked", "likes", "liking"],
  "喜歡": ["like", "liked", "likes", "liking"], "想": ["want", "wanted", "wants", "wanting"],
  "要": ["want", "wanted", "wants", "wanting"], "知": ["know", "knew", "knows", "knowing", "known"],
  "知道": ["know", "knew", "knows", "knowing", "known"],
  "明白": ["understand", "understood", "understands", "understanding", "understood"],
  "記得": ["remember", "remembered", "remembers", "remembering"],
  "忘記": ["forget", "forgot", "forgets", "forgetting", "forgotten"],
  "等": ["wait", "waited", "waits", "waiting", "waited"],
  "等待": ["wait", "waited", "waits", "waiting", "waited"],
  "等候": ["wait", "waited", "waits", "waiting", "waited"],
  "見": ["see", "saw", "sees", "seeing", "seen"], "看見": ["see", "saw", "sees", "seeing", "seen"],
  "睇": ["watch", "watched", "watches", "watching"],
  "看": ["look", "looked", "looks", "looking"],
  "望": ["gaze", "gazed", "gazes", "gazing"],
  "聽": ["listen", "listened", "listens", "listening"],
  "聽見": ["hear", "heard", "hears", "hearing", "heard"],
  "講": ["speak", "spoke", "speaks", "speaking", "spoken"],
  "話": ["say", "said", "says", "saying", "said"], "說": ["say", "said", "says", "saying", "said"],
  "去": ["go", "went", "goes", "going", "gone"], "嚟": ["come", "came", "comes", "coming", "come"],
  "來": ["come", "came", "comes", "coming", "come"],
  "返": ["return", "returned", "returns", "returning"],
  "回": ["return", "returned", "returns", "returning"],
  "食": ["eat", "ate", "eats", "eating", "eaten"], "吃": ["eat", "ate", "eats", "eating", "eaten"],
  "飲": ["drink", "drank", "drinks", "drinking", "drunk"],
  "喝": ["drink", "drank", "drinks", "drinking", "drunk"],
  "瞓": ["sleep", "slept", "sleeps", "sleeping", "slept"],
  "睡": ["sleep", "slept", "sleeps", "sleeping", "slept"],
  "做": ["do", "did", "does", "doing", "done"], "有": ["have", "had", "has", "having", "had"],
  "係": ["be", "was", "is", "being", "been"], "是": ["be", "was", "is", "being", "been"],
  "住": ["live", "lived", "lives", "living"],
  "唱": ["sing", "sang", "sings", "singing", "sung"],
  "笑": ["laugh", "laughed", "laughs", "laughing", "laughed"],
  "喊": ["cry", "cried", "cries", "crying", "cried"], "哭": ["cry", "cried", "cries", "crying", "cried"],
  "夢": ["dream", "dreamed", "dreams", "dreaming", "dreamed"],
  "希望": ["hope", "hoped", "hopes", "hoping"],
  "相信": ["believe", "believed", "believes", "believing"],
  "覺得": ["feel", "felt", "feels", "feeling"],
  "尋找": ["search", "searched", "searches", "searching", "searched"],
  "找": ["look for", "looked for", "looks for", "looking for"],
  "失去": ["lose", "lost", "loses", "losing", "lost"],
  "擁有": ["possess", "possessed", "possesses", "possessing"],
  "放棄": ["give up", "gave up", "gives up", "giving up", "given up"],
  "珍惜": ["cherish", "cherished", "cherishes", "cherishing"],
  "陪伴": ["accompany", "accompanied", "accompanies", "accompanying"],
  "離開": ["leave", "left", "leaves", "leaving", "left"],
  "留下": ["stay", "stayed", "stays", "staying"],
  "開始": ["begin", "began", "begins", "beginning", "begun"],
  "結束": ["end", "ended", "ends", "ending"],
  "繼續": ["continue", "continued", "continues", "continuing"],
  "停止": ["stop", "stopped", "stops", "stopping"],
  "改變": ["change", "changed", "changes", "changing"],
  "消失": ["disappear", "disappeared", "disappears", "disappearing"],
  "出現": ["appear", "appeared", "appears", "appearing"],
  "存在": ["exist", "existed", "exists", "existing"],
  "活著": ["live", "lived", "lives", "living"],
  "呼吸": ["breathe", "breathed", "breathes", "breathing"],
  "擁抱": ["embrace", "embraced", "embraces", "embracing"],
  "親吻": ["kiss", "kissed", "kisses", "kissing"],
  "微笑": ["smile", "smiled", "smiles", "smiling"],
  "擔心": ["worry", "worried", "worries", "worrying"],
  "害怕": ["fear", "feared", "fears", "fearing"],
  "討厭": ["dislike", "disliked", "dislikes", "disliking"],
  "後悔": ["regret", "regretted", "regrets", "regretting"],
  "祈禱": ["pray", "prayed", "prays", "praying"],
  "吹": ["blow", "blew", "blows", "blowing"],
  "飄": ["drift", "drifted", "drifts", "drifting"],
  "落": ["fall", "fell", "falls", "falling", "fallen"],
  "飛": ["fly", "flew", "flies", "flying", "flown"],
  "走": ["walk", "walked", "walks", "walking", "walked"],
  "行": ["walk", "walked", "walks", "walking", "walked"],
  "跑": ["run", "ran", "runs", "running", "run"],
  "跳舞": ["dance", "danced", "dances", "dancing"],
  "寫": ["write", "wrote", "writes", "writing", "written"],
  "讀": ["read", "read", "reads", "reading", "read"],
  "抱": ["hold", "held", "holds", "holding", "held"],
  "攬": ["hold", "held", "holds", "holding", "held"],
  "吻": ["kiss", "kissed", "kisses", "kissing"],
  "閃": ["shine", "shone", "shines", "shining", "shone"],
  "照": ["shine", "shone", "shines", "shining", "shone"],
  "燃": ["burn", "burned", "burns", "burning"],
  "燒": ["burn", "burned", "burns", "burning"],
  "流淚": ["shed tears", "shed tears", "sheds tears", "shedding tears"],
  "想念": ["miss", "missed", "misses", "missing", "missed"],
  "想起": ["recall", "recalled", "recalls", "recalling"],
  "掛住": ["miss", "missed", "misses", "missing", "missed"],
  "牽掛": ["care", "cared", "cares", "caring"],
  "守護": ["protect", "protected", "protects", "protecting"],
  "堅持": ["persist", "persisted", "persists", "persisting"],
  "刻": ["engrave", "engraved", "engraves", "engraving", "engraved"],
  "成": ["become", "became", "becomes", "becoming", "become"],
  "犧牲": ["sacrifice", "sacrificed", "sacrifices", "sacrificing", "sacrificed"],
  "分離": ["part", "parted", "parts", "parting", "parted"],
  "流連": ["linger", "lingered", "lingers", "lingering", "lingered"],
  "抽離": ["pull away", "pulled away", "pulls away", "pulling away", "pulled away"],
  "唏噓": ["sigh", "sighed", "sighs", "sighing", "sighed"],
  "寵溺": ["dote on", "doted on", "dotes on", "doting on", "doted on"],
};

Object.assign(EN_VERBS, {
  "食飯": ["eat", "ate", "eats", "eating", "eaten"],
  "飲茶": ["have tea", "had tea", "has tea", "having tea", "had tea"],
  "瞓覺": ["sleep", "slept", "sleeps", "sleeping", "slept"],
  "睡覺": ["sleep", "slept", "sleeps", "sleeping", "slept"],
  "唱歌": ["sing", "sang", "sings", "singing", "sung"],
  "代表": ["represent", "represented", "represents", "representing", "represented"],
  "相愛": ["love each other", "loved each other", "loves each other", "loving each other", "loved each other"],
  "相遇": ["meet", "met", "meets", "meeting", "met"],
  "重逢": ["meet again", "met again", "meets again", "meeting again", "met again"],
  "分手": ["break up", "broke up", "breaks up", "breaking up", "broken up"],
  "告別": ["say goodbye", "said goodbye", "says goodbye", "saying goodbye", "said goodbye"],
  "懂得": ["know", "knew", "knows", "knowing", "known"],
  "祝福": ["bless", "blessed", "blesses", "blessing", "blessed"],
  "許願": ["wish", "wished", "wishes", "wishing", "wished"],
  "回來": ["come back", "came back", "comes back", "coming back", "come back"],
  "返嚟": ["come back", "came back", "comes back", "coming back", "come back"],
  "回去": ["go back", "went back", "goes back", "going back", "gone back"],
  "醒來": ["wake up", "woke up", "wakes up", "waking up", "woken up"],
  "牽手": ["hold hands", "held hands", "holds hands", "holding hands", "held hands"],
  "放手": ["let go", "let go", "lets go", "letting go", "let go"],
  "睇戲": ["watch a film", "watched a film", "watches a film", "watching a film", "watched a film"],
  "愚弄": ["fool", "fooled", "fools", "fooling", "fooled"],
  "暗湧": ["well up", "welled up", "wells up", "welling up", "welled up"],
});

/* ================= CC-CEDICT gloss selection =================
 * The old pipeline took the first definition, which is how a line
 * became "surname Leng wind worry sullen…": 冷's first CC-CEDICT
 * sense is the surname Leng. Filter surname / variant / cross-
 * reference senses, then prefer a short common sense. */
export function cleanGloss(gloss: string): string {
  return String(gloss || "")
    /* Pinyin annotations never reach the output: "成都[Cheng2 du1]"
       and "家姐 [gaa1 ze1]" lose their bracketed part entirely. */
    .replace(/\[[^\]]*\]/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/（[^）]*）/g, "")
    .split(/[,;，；]/)[0]!
    .replace(/^(?!he\/she|him\/her|his\/her)([^/]+)\s*\/.*$/i, "$1")
    .replace(/^to\s+/i, "")
    .replace(/\s+/g, " ")
    .trim();
}

/* Glosses that must never surface in a lyrics translation, whatever
 * dictionary they came from: surname / proper-noun senses,
 * cross-references ("short name for Chengdu 成都[Cheng2 du1]"),
 * classifier notes, pinyin annotations, and the specific
 * word-by-word artefacts Lam reported ("quarter" for 刻, "common
 * you", "ability", "Yes how"). */
const BAD_GLOSS_RE =
  /\[[^\]]*\]|\bsurname\b|\bproper noun\b|^(variant|old variant|see|abbr\.|abbreviation|short name for|old name for|former name for|name of|CL:)\b|\bquarter of an hour\b|^quarter$|^common you$|^ability$|^yes how$/i;

export function isBadGloss(gloss: string): boolean {
  const g = String(gloss || "").trim();
  if (!g) return true;
  return BAD_GLOSS_RE.test(g);
}

export function pickCedictGloss(
  defs: string[],
  filterProperNouns: boolean,
): string {
  const usable = (defs || [])
    .map((d) => String(d || "").trim())
    .filter((d) => {
      if (!d) return false;
      /* Lyrics mode always drops surname / proper-noun /
         cross-reference senses, even if the admin toggle is off:
         a song line is never about a family name. */
      if (isBadGloss(d)) return false;
      if (/^(Japanese|Korean|Vietnamese)\b/i.test(d)) return false;
      if (/\b(surname|proper noun)\b/i.test(d)) return false;
      return true;
    });
  if (!usable.length) return "";
  // Prefer the first sense that is not a proper noun / place name
  // (capitalised single word) when filtering is on.
  const ranked = usable.slice().sort((a, b) => {
    const score = (d: string) => {
      let sc = 0;
      if (filterProperNouns && /^[A-Z][A-Za-z' -]*$/.test(d.split(";")[0]!.trim())) sc += 10;
      if (/^(surname|variant|see)\b/i.test(d)) sc += 20;
      sc += Math.min(6, cleanGloss(d).split(/\s+/).length);
      return sc;
    };
    return score(a) - score(b);
  });
  const gloss = cleanGloss((ranked[0] ?? "").split(/;\s*/)[0] ?? "");
  return isBadGloss(gloss) ? "" : gloss;
}

/* ================= Post-processing ================= */
export function postProcess(text: string, target: TargetLang): string {
  let out = String(text || "").replace(/\s+/g, " ").trim();
  if (!out) return out;
  if (target === "zh") {
    out = out
      .replace(/\s+/g, "")
      .replace(/,/g, "，").replace(/\./g, "。").replace(/\?/g, "？")
      .replace(/!/g, "！").replace(/;/g, "；").replace(/:/g, "：")
      .replace(/，+/g, "，").replace(/。+/g, "。");
    if (!/[。？！…]$/.test(out) && out.length > 2) out += "。";
    return out;
  }
  out = out.replace(/\s+([,.])/g, "$1").replace(/([,.])\s*/g, "$1 ");
  if (target === "en") {
    out = out
      .replace(/\bI am\b/g, "I'm")
      .replace(/\bdo not\b/gi, "don't")
      .replace(/\bdoes not\b/gi, "doesn't")
      .replace(/\bcannot\b/gi, "can't")
      .replace(/\bwill not\b/gi, "won't")
      .replace(/\bit is\b/gi, "it's")
      .replace(/\ba ([aeiou])/gi, "an $1")
      .replace(/\bi\b/g, "I");
  } else {
    // French: elision, then a narrow no-break space before ? ! ; :
    out = out
      .replace(/\b(le|la) ([aeiouyàâäéèêëîïôöùûüÿh])/gi, "l'$2")
      .replace(/\bde ([aeiouyàâäéèêëîïôöùûüÿh])/gi, "d'$1")
      .replace(/\bje ([aeiouyàâäéèêëîïôöùûüÿh])/gi, "j'$1")
      .replace(/\bne ([aeiouyàâäéèêëîïôöùûüÿh])/gi, "n'$1")
      .replace(/\bque ([aeiouyàâäéèêëîïôöùûüÿh])/gi, "qu'$1")
      .replace(/\bse ([aeiouyàâäéèêëîïôöùûüÿh])/gi, "s'$1")
      .replace(/\b(me|te) ([aeiouyàâäéèêëîïôöùûüÿh])/gi, (_m, p1: string, p2: string) =>
        (p1.toLowerCase() === "me" ? "m'" : "t'") + p2,
      )
      .replace(/\s*([?!;:])/g, " $1");
  }
  out = out.replace(/\s+/g, " ").trim();
  out = out.charAt(0).toUpperCase() + out.slice(1);
  if (!/[.?!…]$/.test(out) && out.split(/\s+/).length >= 2) out += ".";
  return out;
}

/* ================= Segmentation + grammar ================= */
export interface LookupHit {
  gloss: string;
  jyut?: string;
  source: "course" | "cedict";
  weight?: number;
  /** True when a French gloss fell back to English. */
  glossIsEnglishFallback?: boolean;
}

export interface TranslationMemoryHit {
  translation: string;
  note?: string;
  /** Number of TM segments that produced the hit. */
  segments?: number;
  kind?: "sentence" | "vocab" | "lesson-title";
}

export interface TranslateDeps {
  /** Translation memory (course corpus): consulted FIRST,
   *  before [NMT] and [IMPROVED_RULES]. */
  tm?: (line: string, target: TargetLang) => TranslationMemoryHit | null;
  exact?: (line: string) => { translation: string; note?: string } | null;
  course?: (word: string, target: TargetLang) => LookupHit | null;
  cedict?: (word: string, target: TargetLang) => LookupHit | null;
  fold?: (s: string) => string;
}

export interface OfflineToken {
  chars: string;
  gloss: string;
  jyut: string;
  known: boolean;
  source: "exact" | "expression" | "function" | "course" | "cedict" | "latin" | "unknown" | "punct";
  type: string;
  confidence: number;
}

/** Real path that produced a line, in pipeline order:
 * [TRANSLATION_MEMORY] → [NMT] → [IMPROVED_RULES] →
 * [FALLBACK_DICT]. [NMT] is only ever emitted by a neural model
 * that actually ran. [MANUAL] marks a line the administrator
 * edited by hand. */
export type TranslationPath =
  | "TRANSLATION_MEMORY" | "PHRASE_TABLE" | "IMPROVED_RULES"
  | "FALLBACK_DICT" | "LOW_CONFIDENCE" | "NMT" | "MANUAL";

/** Per-line provenance exposed to the UI / API (Lam, N.5). */
export interface TranslationProvenance {
  path: TranslationPath;
  model: string | null;
  confidence: number;
  elapsed_ms: number;
  downloaded_bytes: number;
}

export interface OfflineTranslation {
  translation: string;
  /** Trace of the path used for this line, e.g. [IMPROVED_RULES]. */
  path: TranslationPath;
  tokens: OfflineToken[];
  known: number;
  total: number;
  confidence: number; // 0..1
  lowConfidence: boolean;
  exact: boolean;
  note: string;
  model: string | null;
  elapsedMs: number;
  downloadedBytes: number;
  provenance: TranslationProvenance;
}

function withProvenance(
  base: Omit<OfflineTranslation, "provenance" | "model" | "elapsedMs" | "downloadedBytes">,
  startedAt: number,
  model: string | null = null,
  downloadedBytes = 0,
): OfflineTranslation {
  const elapsedMs = Math.max(0, Math.round(performance.now() - startedAt));
  return {
    ...base, model, elapsedMs, downloadedBytes,
    provenance: {
      path: base.path, model, confidence: base.confidence,
      elapsed_ms: elapsedMs, downloaded_bytes: downloadedBytes,
    },
  };
}

const HAN_RE = /[\u3400-\u9fff\uf900-\ufaff]/;

/** Dictionary alternatives ("also / all", "there is no / have
 *  not", "please / thank you") must never reach a displayed
 *  translation: keep the first alternative, except pronoun
 *  forms like he/she. */
function firstAlternative(gloss: string): string {
  return String(gloss || "")
    .replace(/^(?!he\/she|him\/her|his\/her)([^/]+)\s*\/.*$/i, "$1")
    .trim();
}

function tokenGloss(
  chars: string,
  target: TargetLang,
  deps: TranslateDeps,
  settings: ModuleSettings,
): { token: OfflineToken; score: number } | null {
  const folded = deps.fold ? deps.fold(chars) : chars;
  if (settings.expressions.enabled) {
    const expr = EXPRESSION_MAP[chars] || EXPRESSION_MAP[folded];
    if (expr) {
      const gloss = firstAlternative(
        target === "en" ? expr[0] : target === "fr" ? expr[1] : expr[2]);
      const fnType = (FUNCTION_WORDS[chars] || FUNCTION_WORDS[folded])?.[0];
      return {
        token: { chars, gloss, jyut: "", known: true, source: "expression", type: fnType || "expression", confidence: 0.97 },
        score: chars.length * 30 + 42 + chars.length * chars.length * 8,
      };
    }
  }
  const fn = FUNCTION_WORDS[chars] || FUNCTION_WORDS[folded];
  if (fn) {
    const gloss = firstAlternative(
      target === "en" ? fn[1] : target === "fr" ? fn[2] : fn[3]);
    return {
      token: { chars, gloss, jyut: "", known: true, source: "function", type: fn[0], confidence: 0.95 },
      score: chars.length * 28 + 12,
    };
  }
  if (settings.course.enabled && deps.course) {
    const hit = deps.course(folded, target) || deps.course(chars, target);
    if (hit && hit.gloss && !isBadGloss(hit.gloss)) {
      const conf = hit.glossIsEnglishFallback ? 0.62 : chars.length > 1 ? 0.92 : 0.85;
      return {
        token: { chars, gloss: firstAlternative(hit.gloss), jyut: hit.jyut || "", known: true, source: "course", type: "", confidence: conf },
        score: chars.length * (chars.length > 1 ? 26 : 20) + Math.min(10, hit.weight || 0),
      };
    }
  }
  if (settings.ccCedict.enabled && deps.cedict && chars.length <= settings.ccCedict.maxWordLength) {
    const hit = deps.cedict(folded, target) || deps.cedict(chars, target);
    if (hit && hit.gloss && !isBadGloss(hit.gloss)) {
      const conf = chars.length > 1 ? 0.74 : 0.48;
      return {
        token: { chars, gloss: firstAlternative(hit.gloss), jyut: hit.jyut || "", known: true, source: "cedict", type: "", confidence: hit.glossIsEnglishFallback ? Math.min(conf, 0.58) : conf },
        score: chars.length * (chars.length > 1 ? 18 : 8),
      };
    }
  }
  return null;
}

/** Cantonese segmentation by dynamic programming: the path that
 * maximises expression/course coverage and minimises unknown or
 * single-character dictionary guesses. This replaces greedy
 * longest-match, which is what produced surname-style output. */
export function segmentLine(
  segment: string,
  target: TargetLang,
  deps: TranslateDeps,
  settings: ModuleSettings,
): OfflineToken[] {
  const n = segment.length;
  if (!n) return [];
  const best: { score: number; token: OfflineToken | null; next: number }[] =
    Array.from({ length: n + 1 }, () => ({ score: -Infinity, token: null, next: n }));
  best[n] = { score: 0, token: null, next: n };
  for (let i = n - 1; i >= 0; i--) {
    const ch = segment[i]!;
    if (!HAN_RE.test(ch)) {
      // Latin word / digits / other: keep as one token.
      let j = i + 1;
      if (/[A-Za-z0-9]/.test(ch)) {
        while (j < n && /[A-Za-z0-9'’-]/.test(segment[j]!)) j++;
      }
      const word = segment.slice(i, j);
      const score = word.length * 24 + (best[j]?.score ?? -Infinity);
      if (score > (best[i]?.score ?? -Infinity)) {
        best[i] = {
          score,
          token: { chars: word, gloss: word, jyut: "", known: true, source: "latin", type: "", confidence: 0.9 },
          next: j,
        };
      }
      continue;
    }
    const maxLen = Math.min(
      Math.max(EXPRESSION_MAX_LEN, 8),
      n - i,
    );
    for (let len = 1; len <= maxLen; len++) {
      const word = segment.slice(i, i + len);
      if (![...word].every((c) => HAN_RE.test(c))) break;
      const hit = tokenGloss(word, target, deps, settings);
      if (!hit) continue;
      const score = hit.score - 14 + (best[i + len]?.score ?? -Infinity);
      if (score > (best[i]?.score ?? -Infinity)) {
        best[i] = { score, token: hit.token, next: i + len };
      }
    }
    // Unknown single character: always available, heavily penalised.
    const unknownScore = -32 + (best[i + 1]?.score ?? -Infinity);
    if (unknownScore > (best[i]?.score ?? -Infinity)) {
      best[i] = {
        score: unknownScore,
        token: { chars: ch, gloss: ch, jyut: "", known: false, source: "unknown", type: "", confidence: 0 },
        next: i + 1,
      };
    }
  }
  const tokens: OfflineToken[] = [];
  let i = 0;
  while (i < n) {
    const step = best[i];
    if (!step || !step.token) break;
    tokens.push(step.token);
    i = step.next > i ? step.next : i + 1;
  }
  return tokens;
}

interface WorkToken extends OfflineToken {
  out: string;
  drop?: boolean;
  tense?: "past" | "progressive" | "experiential";
  negated?: boolean;
  aux?: string;
}

const PRONOUN_INDEX: Record<string, number> = {
  "我": 0, "我都": 0, "你": 1, "佢": 2, "他": 2, "她": 2,
  "我哋": 3, "我們": 3, "你哋": 4, "你們": 4,
  "佢哋": 5, "他們": 5, "她們": 5,
};
const EN_OBJECT: Record<string, string> = {
  "我": "me", "你": "you", "佢": "him/her", "他": "him", "她": "her",
  "我哋": "us", "我們": "us", "你哋": "you", "你們": "you",
  "佢哋": "them", "他們": "them", "她們": "them",
};
const EN_POSSESSIVE: Record<string, string> = {
  "我": "my", "你": "your", "佢": "his/her", "他": "his", "她": "her",
  "我哋": "our", "我們": "our", "你哋": "your", "你們": "your",
  "佢哋": "their", "他們": "their", "她們": "their",
};
const FR_CLITIC: Record<string, string> = {
  "我": "me", "你": "te", "佢": "le/la", "他": "le", "她": "la",
  "我哋": "nous", "我們": "nous", "你哋": "vous", "你們": "vous",
  "佢哋": "les", "他們": "les", "她們": "les",
};
const FR_POSSESSIVE: Record<string, string> = {
  "我": "mon", "你": "ton", "佢": "son", "他": "son", "她": "son",
  "我哋": "notre", "我們": "notre", "你哋": "votre", "你們": "votre",
  "佢哋": "leur", "他們": "leur", "她們": "leur",
};
const LOCATION_CHARS = new Set([
  "心裏", "心裡", "心中", "心入面", "身邊", "眼前", "面前", "背後",
  "夢裏", "夢中", "雨中", "風中", "雪中", "夜裏", "天上", "人間",
  "遠方", "遠處", "天邊",
]);
const ADVERB_CHARS = new Set([
  "憂憂郁郁", "憂憂鬱鬱", "默默", "靜靜", "輕輕", "深深", "慢慢",
  "漸漸", "匆匆", "依依", "茫茫", "漫漫", "遙遙",
]);

function isVerbToken(tok: WorkToken): boolean {
  return Boolean(FR_VERBS[tok.chars] || EN_VERBS[tok.chars]);
}

function conjugate(
  tok: WorkToken,
  target: "en" | "fr",
  subject: WorkToken | null,
): string {
  if (target === "fr") {
    const forms = FR_VERBS[tok.chars];
    if (!forms) return tok.out;
    const idx = subject ? (PRONOUN_INDEX[subject.chars] ?? 2) : 2;
    if (tok.tense === "past" || tok.tense === "experiential") {
      const etreVerbs = ["去", "嚟", "來", "返", "回", "留下", "留低", "落", "出現", "醒來", "入睡", "死", "生", "到", "離開"];
      const aux = etreVerbs.includes(tok.chars)
        ? (["suis", "es", "est", "sommes", "êtes", "sont"][idx] ?? "est")
        : (["ai", "as", "a", "avons", "avez", "ont"][idx] ?? "a");
      const deja = tok.tense === "experiential" ? "déjà " : "";
      return `${aux} ${deja}${forms[7] ?? forms[0]}`;
    }
    if (tok.tense === "progressive") {
      const etre = ["suis", "es", "est", "sommes", "êtes", "sont"][idx] ?? "est";
      return `${etre} en train de ${forms[0]}`;
    }
    return forms[idx + 1] ?? forms[0] ?? tok.out;
  }
  const forms = EN_VERBS[tok.chars];
  if (!forms) return tok.out;
  if (tok.tense === "past") return forms[1] ?? tok.out;
  if (tok.tense === "progressive") {
    const be = !subject ? "is"
      : subject.chars === "我" ? "am"
      : ["佢", "他", "她"].includes(subject.chars) ? "is" : "are";
    return `${be} ${forms[3] ?? forms[0]}`;
  }
  if (tok.tense === "experiential") {
    const have = subject && ["佢", "他", "她"].includes(subject.chars) ? "has" : "have";
    return `${have} ${forms[4] ?? forms[1] ?? forms[0]}`;
  }
  if (subject && ["佢", "他", "她"].includes(subject.chars)) {
    return forms[2] ?? tok.out;
  }
  return forms[0] ?? tok.out;
}

function grammarTransform(
  input: OfflineToken[],
  target: TargetLang,
): { text: string; question: boolean } {
  if (target === "zh") {
    let question = input.some((t) => t.type === "question" || t.type === "particle-question");
    const toks = input.slice();
    // Trailing 未 = "…yet?" question.
    let yetQuestion = false;
    if (toks.length > 1 && toks[toks.length - 1]?.chars === "未") {
      toks.pop();
      yetQuestion = true;
      question = true;
    }
    const parts: string[] = [];
    for (let i = 0; i < toks.length; i++) {
      const tok = toks[i]!;
      const next = toks[i + 1];
      // Verb + 緊 -> 正在 + verb.
      if (next && next.chars === "緊" && isVerbToken(tok as WorkToken)) {
        parts.push("正在" + (WRITTEN_ZH[tok.chars] ?? tok.chars));
        i++;
        continue;
      }
      if (tok.chars === "啲" && i > 0) {
        parts.push("一點");
        continue;
      }
      if (tok.source === "expression" || tok.source === "function") {
        parts.push(tok.gloss);
      } else {
        parts.push(WRITTEN_ZH[tok.chars] ?? tok.chars);
      }
    }
    let text = parts.join("");
    if (yetQuestion) text += "了嗎";
    return { text, question };
  }
  const toks: WorkToken[] = input.map((t) => ({ ...t, out: t.gloss }));
  // Unknown characters never leak into EN/FR output as CJK
  // residue; the line is flagged [LOW_CONFIDENCE] instead.
  for (const tok of toks) if (tok.source === "unknown") tok.drop = true;
  let question = false;
  let yetQuestion = false;
  if (toks.length > 1 && toks[toks.length - 1]?.chars === "未") {
    toks[toks.length - 1]!.drop = true;
    yetQuestion = true;
    question = true;
  }

  // Possessive 嘅/的: pronoun + 嘅 + noun -> possessive adjective;
  // noun + 嘅 + noun -> noun of/de noun; adjective + 嘅 + noun -> adj noun.
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i]!;
    if (tok.type !== "possessive") continue;
    const prev = toks[i - 1];
    const next = toks[i + 1];
    tok.drop = true;
    if (!prev || !next) continue;
    // A dropped/unknown neighbour must not be swapped back into
    // the output (that leaked a lone 刻 into EN/FR): just drop 的.
    if (prev.drop || next.drop) continue;
    if (prev.type === "pronoun") {
      prev.out = target === "en"
        ? (EN_POSSESSIVE[prev.chars] ?? prev.out)
        : (FR_POSSESSIVE[prev.chars] ?? prev.out);
    } else if (prev.source === "expression" || /^(beautiful|pretty|lovely|gentle|warm|happy|sad|deep|true|cold|hot|big|small|new|old|good|beau|joli|doux|chaud|froid|grand|petit|nouveau|bon)/i.test(prev.out)) {
      // adjective-like: keep order, just drop 嘅
    } else {
      // Reorder: next + of/de + prev, by swapping outputs in place.
      const prevOut = prev.out;
      prev.out = next.out;
      next.out = `${target === "en" ? "of" : "de"} ${prevOut}`;
    }
  }

  // Aspect markers attach to the preceding verb.
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i]!;
    if (!tok.type.startsWith("aspect-")) continue;
    const prev = [...toks.slice(0, i)].reverse().find((t) => !t.drop && isVerbToken(t));
    if (prev) {
      prev.tense = tok.type === "aspect-past" ? "past"
        : tok.type === "aspect-progressive" ? "progressive"
        : tok.type === "aspect-experiential" ? "experiential"
        : prev.tense;
    }
    if (tok.type !== "aspect-all" && tok.type !== "aspect-finish") tok.drop = true;
  }

  // Particles and classifiers disappear; question particles mark ?.
  for (const tok of toks) {
    if (tok.type === "particle" || tok.type === "classifier") tok.drop = true;
    if (tok.type === "particle-question") { tok.drop = true; question = true; }
    if (tok.type === "question" && toks.some((t) => !t.drop && t.type === "pronoun")) question = true;
  }

  // Negation combines with the following verb.
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i]!;
    if (!tok.type.startsWith("negation")) continue;
    const next = toks.slice(i + 1).find((t) => !t.drop);
    tok.drop = true;
    if (!next) continue;
    next.negated = true;
    if (tok.type === "negation-yet") next.out = next.out; // handled below
    (next as WorkToken & { negKind?: string }).negKind = tok.type;
  }

  // Auxiliaries combine with the following verb.
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i]!;
    if (!tok.type.startsWith("aux-")) continue;
    const next = toks.slice(i + 1).find((t) => !t.drop && isVerbToken(t));
    if (next) {
      next.aux = tok.type;
      tok.drop = true;
    }
  }

  // Comparative: adjective + 啲 (more), adjective + 過 + noun (than).
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i]!;
    if (tok.chars === "啲" && i > 0) {
      const prev = toks[i - 1]!;
      if (prev && !prev.drop && prev.type !== "pronoun" && prev.type !== "demonstrative") {
        const beforePrev = toks[i - 2];
        if (!(beforePrev && beforePrev.type === "adverb-very")) {
          prev.out = `${target === "en" ? "more" : "plus"} ${prev.out}`;
        }
        tok.drop = true;
      }
    }
  }

  // Subject detection for conjugation (first pronoun before a verb).
  const firstVerbIndex = toks.findIndex((t) => !t.drop && isVerbToken(t));
  const pronounSubject = toks
    .slice(0, firstVerbIndex === -1 ? toks.length : firstVerbIndex)
    .find((t) => !t.drop && t.type === "pronoun") ?? null;
  const hasNounSubject = firstVerbIndex > 0 && toks
    .slice(0, firstVerbIndex)
    .some((t) => !t.drop && t.type !== "question" && !t.type.startsWith("adverb")
      && t.type !== "particle" && t.type !== "demonstrative");
  const subject = pronounSubject
    ?? (hasNounSubject
      ? ({ chars: "佢", type: "pronoun" } as WorkToken)
      : null);

  // French object clitics + English object pronouns; conjugation.
  for (let i = 0; i < toks.length; i++) {
    const tok = toks[i]!;
    if (tok.drop || !isVerbToken(tok)) continue;
    const next = toks.slice(i + 1).find((t) => !t.drop);
    const afterNext = next ? toks[toks.indexOf(next) + 1] ?? null : null;
    let clitic = "";
    if (next && !next.drop && next.type === "pronoun" && next !== subject
      && !(afterNext && afterNext.type === "possessive")) {
      if (target === "fr" && FR_CLITIC[next.chars]) {
        clitic = FR_CLITIC[next.chars]!;
        next.drop = true;
      } else if (target === "en" && EN_OBJECT[next.chars]) {
        next.out = EN_OBJECT[next.chars]!;
      }
    }
    let verbOut = conjugate(tok, target, subject);
    if (tok.aux) {
      const infFr = FR_VERBS[tok.chars]?.[0] ?? tok.out;
      const baseEn = EN_VERBS[tok.chars]?.[0] ?? tok.out;
      const idx = subject ? (PRONOUN_INDEX[subject.chars] ?? 2) : 2;
      if (target === "fr") {
        if (tok.aux === "aux-will") {
          const aller = ["vais", "vas", "va", "allons", "allez", "vont"][idx];
          verbOut = `${aller} ${infFr}`;
        } else if (tok.aux === "aux-want") {
          const vouloir = ["veux", "veux", "veut", "voulons", "voulez", "veulent"][idx];
          verbOut = `${vouloir} ${infFr}`;
        } else if (tok.aux === "aux-can") {
          const pouvoir = ["peux", "peux", "peut", "pouvons", "pouvez", "peuvent"][idx];
          verbOut = `${pouvoir} ${infFr}`;
        } else if (tok.aux === "aux-should") {
          const devoir = ["devrais", "devrais", "devrait", "devrions", "devriez", "devraient"][idx];
          verbOut = `${devoir} ${infFr}`;
        } else if (tok.aux === "aux-must") {
          const devoir = ["dois", "dois", "doit", "devons", "devez", "doivent"][idx];
          verbOut = `${devoir} ${infFr}`;
        } else if (tok.aux === "aux-dare") {
          verbOut = `ose ${infFr}`;
        } else if (tok.aux === "aux-know") {
          const savoir = ["sais", "sais", "sait", "savons", "savez", "savent"][idx];
          verbOut = `${savoir} ${infFr}`;
        }
      } else {
        if (tok.aux === "aux-will") verbOut = `will ${baseEn}`;
        else if (tok.aux === "aux-want") verbOut = `want to ${baseEn}`;
        else if (tok.aux === "aux-can") verbOut = `can ${baseEn}`;
        else if (tok.aux === "aux-should") verbOut = `should ${baseEn}`;
        else if (tok.aux === "aux-must") verbOut = `must ${baseEn}`;
        else if (tok.aux === "aux-dare") verbOut = `dare to ${baseEn}`;
        else if (tok.aux === "aux-know") verbOut = `know how to ${baseEn}`;
        else if (tok.aux === "aux-willing") verbOut = `be willing to ${baseEn}`;
      }
    }
    if (tok.negated) {
      const kind = (tok as WorkToken & { negKind?: string }).negKind;
      if (target === "fr") {
        verbOut = kind === "negation-yet"
          ? `ne ${verbOut} pas encore`
          : kind === "negation-have"
            ? `n'${verbOut} pas`
            : `ne ${verbOut} pas`;
      } else {
        const baseEn = EN_VERBS[tok.chars]?.[0] ?? tok.out;
        verbOut = kind === "negation-yet"
          ? `have not ${EN_VERBS[tok.chars]?.[4] ?? EN_VERBS[tok.chars]?.[1] ?? baseEn} yet`
          : kind === "negation-have"
            ? `do not have`
            : `do not ${baseEn}`;
        if (kind === "negation-have" && tok.chars !== "有") {
          verbOut = `do not ${baseEn}`;
        }
      }
    }
    if (clitic) {
      const infFr = FR_VERBS[tok.chars]?.[0] ?? "";
      if (tok.aux && infFr && verbOut.endsWith(infFr)) {
        verbOut = `${verbOut.slice(0, -infFr.length)}${clitic} ${infFr}`;
      } else if (tok.tense === "progressive" && infFr) {
        verbOut = verbOut.replace(`de ${infFr}`, `de ${clitic} ${infFr}`);
      } else if (tok.negated && verbOut.startsWith("ne ")) {
        verbOut = `ne ${clitic} ${verbOut.slice(3)}`;
      } else {
        verbOut = `${clitic} ${verbOut}`;
      }
    }
    if (target === "en") {
      const prep: Record<string, string> = {
        "等": "for", "等待": "for", "等候": "for", "聽": "to",
        "牽掛": "about", "關心": "about", "擔心": "about",
        "祈禱": "for", "許願": "for",
      };
      const nextVisible = toks.slice(i + 1).find((t) => !t.drop);
      if (prep[tok.chars] && nextVisible && !verbOut.endsWith(prep[tok.chars]!)) {
        verbOut = `${verbOut} ${prep[tok.chars]}`;
      }
    }
    tok.out = verbOut;
  }

  // Negated non-verbs (冇 + noun etc.): keep a visible negation.
  for (const tok of toks) {
    if (tok.drop || !tok.negated || isVerbToken(tok)) continue;
    tok.out = target === "en" ? `no ${tok.out}` : `pas de ${tok.out}`;
  }

  let visible = toks.filter((t) => !t.drop && t.out.trim());

  // Poetic verb-final inversion: subject … adverb/location + verb
  // at the end -> subject + verb + adverb/location.
  if (visible.length >= 3) {
    const last = visible[visible.length - 1]!;
    const beforeLast = visible[visible.length - 2]!;
    if (
      isVerbToken(last) &&
      (LOCATION_CHARS.has(beforeLast.chars) || ADVERB_CHARS.has(beforeLast.chars))
    ) {
      const rest = visible.slice(0, -2);
      const tail = visible.slice(-2);
      // subject = rest up to first adverb/location, then verb, then tail
      const splitAt = rest.findIndex(
        (t) => LOCATION_CHARS.has(t.chars) || ADVERB_CHARS.has(t.chars),
      );
      if (splitAt > 0) {
        visible = [
          ...rest.slice(0, splitAt),
          last,
          ...rest.slice(splitAt),
          beforeLast,
        ];
      } else if (rest.length) {
        visible = [...rest, last, beforeLast];
      }
      void tail;
    }
  }

  // 一齊 (together) follows the verb in EN/FR.
  const togetherIndex = visible.findIndex((t) => t.chars === "一齊" || t.chars === "一起");
  if (togetherIndex > -1) {
    const verbIndex = visible.findIndex((t, idx) => idx > togetherIndex && isVerbToken(t));
    if (verbIndex > -1) {
      const [together] = visible.splice(togetherIndex, 1);
      if (together) visible.splice(verbIndex, 0, together);
    }
  }

  // Question word fronting (EN/FR).
  const qIndex = visible.findIndex((t) => t.type === "question");
  if (qIndex > 0) {
    const [q] = visible.splice(qIndex, 1);
    if (q) visible.unshift(q);
  }

  // Destination preposition: 去/返/住 + place -> to/à + place.
  const placeChars = new Set(["香港", "廣州", "中國", "日本", "法國", "英國", "美國", "台灣", "澳門", "深圳", "上海", "北京", "學校", "公司", "機場", "酒店", "餐廳", "市場", "街市", "公園", "海邊", "山頂", "城市", "故鄉", "家鄉", "遠方", "天邊", "世界"]);
  for (let i = 0; i < visible.length - 1; i++) {
    const tok = visible[i]!;
    const next = visible[i + 1]!;
    if (["去", "嚟", "來", "返", "回", "到", "住"].includes(tok.chars)
      && (placeChars.has(next.chars) || /^[A-Z]/.test(next.out))) {
      if (!/^(to|à|in|dans)\b/i.test(next.out)) {
        next.out = `${target === "en" ? (tok.chars === "住" ? "in" : "to") : "à"} ${next.out}`;
      }
    }
  }
  let text = visible.map((t) => t.out.trim()).filter(Boolean).join(" ");
  if (target === "en" && visible.some((t) => t.tense === "experiential")) {
    text += yetQuestion ? " yet" : " before";
  }
  text = text
    .replace(/\b(he\/she)\b/gi, "he/she")
    .replace(/\s+/g, " ")
    .trim();
  // A lone noun phrase gets an article in EN/FR when it reads like
  // a subject ("cold wind blows…" -> "a cold wind blows…").
  if (visible.length >= 2 && isVerbToken(visible[1]!) && visible[0]!.type !== "pronoun"
    && visible[0]!.type !== "question" && !visible[0]!.type.startsWith("adverb")
    && !visible[0]!.out.includes(",")) {
    const definite: Record<string, [string, string]> = {
      "月亮": ["the", "la"], "太陽": ["the", "le"], "天空": ["the", "le"],
      "大海": ["the", "la"], "海洋": ["the", "l'"], "世界": ["the", "le"],
      "人生": ["", "la"], "生命": ["", "la"], "死亡": ["", "la"],
      "愛情": ["", "l'"], "命運": ["", "le"], "靈魂": ["the", "l'"],
      "時光": ["", "le"], "歲月": ["the", "les"],
    };
    const def = definite[visible[0]!.chars];
    if (target === "en" && !/^(a|an|the|my|your|his|her|our|their|this|that)\b/i.test(text)) {
      if (def && def[0]) text = `${def[0]} ${text}`;
      else if (visible[0]!.out.trim().includes(" ")) text = `a ${text}`;
    }
    if (target === "fr" && !/^(un|une|le|la|les|mon|ton|son|notre|votre|leur|ce|cette|l')/i.test(text)) {
      if (def && def[1]) text = def[1] === "l'" ? `l'${text}` : `${def[1]} ${text}`;
      else if (visible[0]!.out.trim().includes(" ")) {
        const feminine = ["lune", "nuit", "vie", "mort", "âme", "voix", "chanson", "larme", "étoile", "mer", "terre", "ville", "maison", "fleur", "feuille", "pluie", "neige", "saison", "année", "histoire", "mémoire", "lumière", "ombre", "musique", "danse", "joie", "tristesse", "douleur", "peur", "liberté", "vérité", "beauté", "jeunesse", "enfance", "eau", "main", "tête", "bouche", "oreille", "jambe", "peau", "famille", "mère", "sœur", "fille", "femme", "rue", "école", "porte", "fenêtre", "couleur", "fête", "colère", "honte", "fierté"];
        const head = visible[0]!.out.trim().split(/\s+/).pop()!.toLowerCase();
        text = `${feminine.includes(head) ? "une" : "un"} ${text}`;
      }
    }
  }
  return { text, question };
}

/** EN/FR output never carries CJK residue: an unknown character
 * or a dictionary gloss that kept its characters is removed
 * (the line's confidence already reflects the gap). */
function stripCjkResidue(text: string, target: TargetLang): string {
  if (target === "zh") return text;
  return text
    .replace(/[\u3400-\u9fff\uf900-\ufaff]+/g, " ")
    .replace(/\s+([,.?!;:])/g, "$1")
    .replace(/\s+/g, " ")
    .trim();
}

/** Improved offline translation of one lyrics line. No network:
 * exact preloaded sentence, else Cantonese segmentation over the
 * expression table + course dictionary + CC-CEDICT, grammar
 * handling, post-processing, and an honest confidence score. */
export function translateLineOffline(
  line: string,
  target: TargetLang,
  deps: TranslateDeps,
  settings: ModuleSettings,
): OfflineTranslation {
  const startedAt = performance.now();
  const raw = String(line || "").trim();
  if (!raw) {
    return withProvenance({ translation: "", path: "LOW_CONFIDENCE", tokens: [], known: 0, total: 0, confidence: 1, lowConfidence: false, exact: false, note: "" }, startedAt);
  }
  // 1) Translation memory first: course sentences, bundled
  // lyrics and whole-line course vocabulary, EN/FR/中文.
  if (settings.translationMemory.enabled && deps.tm) {
    const tm = deps.tm(raw, target);
    if (tm && tm.translation) {
      const clean = stripCjkResidue(tm.translation.replace(/\[[^\]]*\]/g, ""), target);
      return withProvenance({
        translation: settings.postProcessing.enabled ? postProcess(clean, target) : clean,
        tokens: [{ chars: raw, gloss: tm.translation, jyut: "", known: true, source: "exact", type: "", confidence: 0.99 }],
        path: "TRANSLATION_MEMORY",
        known: 1, total: 1, confidence: 0.99, lowConfidence: false,
        exact: true, note: tm.note || "",
      }, startedAt);
    }
  }
  // 2) Exact phrase table (when TM is off or has no hit).
  const exact = deps.exact ? deps.exact(raw) : null;
  if (exact && exact.translation) {
    return withProvenance({
      translation: stripCjkResidue(settings.postProcessing.enabled
        ? postProcess(exact.translation.replace(/\[[^\]]*\]/g, ""), target)
        : exact.translation.replace(/\[[^\]]*\]/g, ""), target),
      tokens: [{ chars: raw, gloss: exact.translation, jyut: "", known: true, source: "exact", type: "", confidence: 0.99 }],
      path: "PHRASE_TABLE",
      known: 1, total: 1, confidence: 0.99, lowConfidence: false,
      exact: true, note: exact.note || "",
    }, startedAt);
  }
  // Split on punctuation, keeping it as sentence boundaries.
  const segments = raw.split(/([，。？！、；：,.?!;:…]+)/).filter(Boolean);
  const allTokens: OfflineToken[] = [];
  const outParts: string[] = [];
  let question = false;
  for (const segment of segments) {
    if (/^[，。？！、；：,.?!;:…]+$/.test(segment)) {
      if (/[？?]/.test(segment)) question = true;
      outParts.push(segment);
      continue;
    }
    const clean = segment.replace(/\s+/g, "");
    if (!clean) continue;
    if (![...clean].some((c) => HAN_RE.test(c))) {
      // Romanisation / English hook line: leave as-is.
      allTokens.push({ chars: segment.trim(), gloss: segment.trim(), jyut: "", known: true, source: "latin", type: "", confidence: 0.9 });
      outParts.push(segment.trim());
      continue;
    }
    const tokens = segmentLine(clean, target, deps, settings);
    allTokens.push(...tokens);
    const transformed = grammarTransform(tokens, target);
    if (transformed.question) question = true;
    if (transformed.text) outParts.push(transformed.text);
  }
  let translation = (target === "zh"
    ? outParts.join("")
    : outParts.join(" ").replace(/\s+([,.?!;:])/g, "$1")
  ).replace(/\[[^\]]*\]/g, "");
  if (question && !/[?？]$/.test(translation.trim())) {
    translation = translation.trim().replace(/[.。]$/, "") + (target === "zh" ? "？" : "?");
  }
  if (settings.postProcessing.enabled) {
    translation = postProcess(translation, target);
    if (question && !/[?？]$/.test(translation)) {
      translation = translation.replace(/[.。]$/, "") + (target === "zh" ? "？" : "?");
    }
  }
  translation = stripCjkResidue(translation, target);
  const hanTokens = allTokens.filter((t) => [...t.chars].some((c) => HAN_RE.test(c)));
  const totalChars = hanTokens.reduce((sum, t) => sum + t.chars.length, 0) || 1;
  const confidence = hanTokens.reduce(
    (sum, t) => sum + t.confidence * t.chars.length,
    0,
  ) / totalChars;
  const known = hanTokens.filter((t) => t.known).length;
  const unknownChars = hanTokens
    .filter((t) => !t.known)
    .reduce((sum, t) => sum + t.chars.length, 0);
  const lowConfidence =
    confidence * 100 < settings.improved.lowConfidenceThreshold
    || unknownChars / totalChars >= 0.05
    || !translation.trim();
  /* Path trace: a line fully covered by the expression table is
     [PHRASE_TABLE]; a line the improved segmentation + grammar
     handled is [IMPROVED_RULES]; anything under the confidence
     threshold is [LOW_CONFIDENCE] — never a silent word-by-word
     sentence. [FALLBACK_DICT] is emitted by the legacy pipeline
     in legacy.ts when the improved module is disabled, and
     [NMT] by nothing today (no model installed). */
  const expressionChars = hanTokens
    .filter((t) => t.source === "expression")
    .reduce((sum, t) => sum + t.chars.length, 0);
  const path: TranslationPath = lowConfidence
    ? "LOW_CONFIDENCE"
    : expressionChars >= totalChars
      ? "PHRASE_TABLE"
      : "IMPROVED_RULES";
  return withProvenance({
    translation,
    path,
    tokens: allTokens,
    known,
    total: hanTokens.length,
    confidence,
    lowConfidence,
    exact: false,
    note: "",
  }, startedAt);
}
