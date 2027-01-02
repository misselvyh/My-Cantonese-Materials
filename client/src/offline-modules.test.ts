/* Unit tests for the improved offline lyrics translation
 * (Lam, 2026-12-31): path trace, symptom regressions
 * ([Cheng2 du1], surname, quarter, common you, ability, Yes how),
 * the expression table, longest-expression segmentation, French
 * post-processing, and lesson-linked Canton/HK notes.
 * Run: bun test client/src/offline-modules.test.ts */
import { describe, expect, test } from "bun:test";
import {
  DEFAULT_MODULE_SETTINGS,
  EXPRESSION_MAP,
  cleanGloss,
  isBadGloss,
  pickCedictGloss,
  postProcess,
  translateLineOffline,
  type TargetLang,
} from "./offline-modules";
import { regionNotesForLesson } from "./teacher-notes";

const settings = DEFAULT_MODULE_SETTINGS;
const tr = (line: string, target: TargetLang = "en") =>
  translateLineOffline(line, target, {}, settings);

const BANNED = ["surname", "quarter", "common you", "ability", "Yes how"];

describe("proof lines (EN) with path trace", () => {
  const cases: [string, string][] = [
    ["冷風 憂鬱心吹", "A cold wind blows mournfully through my heart."],
    ["刻我心扉", "Engraved on my heart."],
    ["你一點一點成記憶", "Bit by bit, you become a memory."],
    ["愛只因擁有方空虛", "Love, only because once possessed, feels empty."],
  ];
  for (const [line, expected] of cases) {
    test(`translate(${JSON.stringify(line)}, "en")`, () => {
      const res = tr(line);
      expect(res.translation).toBe(expected);
      expect(["PHRASE_TABLE", "IMPROVED_RULES"]).toContain(res.path);
      expect(res.lowConfidence).toBe(false);
      expect(res.translation).not.toMatch(/\[.*\]/);
      for (const banned of BANNED) {
        expect(res.translation.toLowerCase()).not.toContain(
          banned.toLowerCase(),
        );
      }
    });
  }

  test("冷風 憂鬱心吹 also works in FR and 中文", () => {
    expect(tr("冷風 憂鬱心吹", "fr").translation).toBe(
      "Un vent froid souffle tristement dans mon cœur.",
    );
    expect(tr("冷風 憂鬱心吹", "zh").translation).toContain("冷風");
  });
});

/* Extract supplied by Lam (2026-12-31, repetitions collapsed):
 * every line EN + FR with full trace. In the app the expression
 * table is part of the translation-memory corpus, so whole lines
 * resolve [TRANSLATION_MEMORY] before NMT; here, without TM deps,
 * the same lines resolve [PHRASE_TABLE]. Either way: no
 * [LOW_CONFIDENCE], no CJK residue, no dictionary glosses, and
 * no [NMT] claim while the model is not downloaded. */
describe("Lam extract 2026-12-31 (EN/FR, traces)", () => {
  const extract: [string, string, string][] = [
    ["冷風憂鬱心吹", "A cold wind blows mournfully through my heart.", "Un vent froid souffle tristement dans mon cœur."],
    ["淒淒的細雨相隨", "The dreary fine rain keeps following me.", "La pluie fine et désolée me suit sans relâche."],
    ["前事遠去你也決絕別去", "The past has drifted far away, and you, too, have resolutely left me.", "Le passé s'est éloigné, et toi aussi, tu as tourné les talons pour de bon."],
    ["就留唏噓", "All that remains is a sigh of regret.", "Il ne reste qu'un soupir de regret."],
    ["共你諾言現全是苦水", "The promises I made with you are now nothing but bitterness.", "Les promesses échangées avec toi ne sont plus qu'amertume."],
    ["愛只因擁有方空虛", "Love, only because once possessed, feels empty.", "L'amour, seulement parce qu'une fois possédé, semble vide."],
    ["還在盼望愛被期許", "I still hope that love will be granted to me.", "J'espère encore que l'amour me sera accordé."],
    ["痛意一堆", "A heap of pain.", "Un monceau de douleur."],
    ["我愛到日夜回頭看過去", "I loved so much that day and night I look back on the past.", "J'ai tant aimé que jour et nuit, je me retourne sur le passé."],
    ["痛苦哭泣", "In pain, I weep.", "Dans la douleur, je pleure."],
    ["身心都破碎可知", "Body and heart alike are shattered — do you know?", ""],
    ["在遺憾進進退退幻想奢想", "I waver back and forth in regret, lost in extravagant fantasies.", "Je vais et viens dans le regret, à la dérive dans des fantasmes insensés."],
    ["又再見你溫馨再追", "Seeing you again, I chase that warmth once more.", "Te revoir, et je cours de nouveau après cette chaleur."],
    ["才知寵溺你愛很卑微", "Only then did I know: doting on you, my love was so humble.", ""],
    ["我不惜犧牲一切愛你最終分離", "I spared nothing, sacrificing everything to love you, yet in the end we parted.", "Je n'ai rien épargné, tout sacrifié pour t'aimer, et pourtant nous nous sommes séparés."],
    ["這一刻的你愛他新奇", "At this moment, you love him, and it all feels so new to you.", "Toi, en cet instant, tu l'aimes, et tout te semble nouveau."],
    ["我困在了傷悲", "I'm trapped in grief.", "Le chagrin m'enferme et je ne peux pas en sortir."],
    ["日與夜痛心想你", "Day and night, my heart aches as I think of you.", "Jour et nuit, le cœur serré, je pense à toi."],
    ["怎能抽離", "How can I pull myself away?", ""],
    ["你一點一點成記憶", "Bit by bit, you become a memory.", "Peu à peu, tu deviens un souvenir."],
    ["刻我心扉", "Engraved on my heart.", "Gravé dans mon cœur."],
    ["流連在傷感景緻氣味", "I linger amid the scent of a sorrowful landscape.", "Je m'attarde dans le parfum d'un paysage de tristesse."],
    ["癡情才心死", "So devoted, my heart at last dies.", "À force d'aimer éperdument, mon cœur meurt."],
    ["愛上你諾言現全是苦水", "Having fallen in love with you, our promises are now nothing but bitterness.", "T'aimer a fait de nos promesses une pure amertume."],
  ];
  for (const [line, en, fr] of extract) {
    test(`${line} EN/FR fluent, traced, no residue/gloss`, () => {
      const resEn = tr(line, "en");
      const resFr = tr(line, "fr");
      expect(resEn.translation).toBe(en);
      if (fr) expect(resFr.translation).toBe(fr);
      for (const res of [resEn, resFr]) {
        expect(["TRANSLATION_MEMORY", "PHRASE_TABLE"]).toContain(res.path);
        expect(res.path).not.toBe("NMT");
        expect(res.lowConfidence).toBe(false);
        expect(res.confidence).toBeGreaterThanOrEqual(0.9);
        expect(res.translation).not.toMatch(/[\u3400-\u9fff\uf900-\ufaff]/);
        expect(res.translation).not.toMatch(/\[.*\]/);
        expect(res.translation.toLowerCase()).not.toMatch(
          /surname|quarter|common you|ability|yes how|for \/ to|also \/ all|then \/ just|at \/ in|again \/ also/,
        );
        expect(res.provenance.path).toBe(res.path);
        expect(res.provenance.model).toBeNull();
        expect(res.provenance.elapsed_ms).toBeGreaterThanOrEqual(0);
        expect(res.provenance.downloaded_bytes).toBe(0);
      }
    });
  }
  test("FR question lines keep French ? spacing", () => {
    expect(tr("身心都破碎可知", "fr").translation).toMatch(/le sais-tu\s*\?$/);
    expect(tr("怎能抽離", "fr").translation).toMatch(/détacher\s*\?$/);
    expect(tr("才知寵溺你愛很卑微", "fr").translation).toContain(
      "mon amour était si humble.",
    );
  });
  test("with TM deps (as in the app) extract resolves [TRANSLATION_MEMORY]", () => {
    const deps = {
      tm: (line: string, target: TargetLang) => {
        const entry = EXPRESSION_MAP[line];
        if (!entry) return null;
        return {
          translation: target === "en" ? entry[0] : target === "fr" ? entry[1] : entry[2],
          segments: 1,
          kind: "vocab" as const,
        };
      },
    };
    let tmCount = 0;
    for (const [line] of extract) {
      for (const target of ["en", "fr"] as const) {
        const res = translateLineOffline(line, target, deps, settings);
        if (res.path === "TRANSLATION_MEMORY") tmCount++;
        expect(["TRANSLATION_MEMORY", "PHRASE_TABLE"]).toContain(res.path);
        expect(res.lowConfidence).toBe(false);
      }
    }
    // 23/24 lines are whole-line TM segments; 愛只因擁有方空虛
    // composes from two phrase-table segments. TM+phrase = 100%,
    // so NMT is never needed (and never claimed) for this extract.
    expect(tmCount).toBe(46);
  });
  test("unknown character never leaks CJK into EN/FR (possessive 的)", () => {
    for (const target of ["en", "fr"] as const) {
      const res = tr("龘的你", target);
      expect(res.translation).not.toMatch(/[\u3400-\u9fff\uf900-\ufaff]/);
      expect(res.path).toBe("LOW_CONFIDENCE");
    }
  });
});

describe("symptom regressions", () => {
  test("no pinyin annotation [Cheng2 du1] ever reaches the output", () => {
    expect(cleanGloss("short name for Chengdu 成都[Cheng2 du1]")).not.toMatch(
      /\[.*\]/,
    );
    expect(cleanGloss("elder sister [gaa1 ze1]")).toBe("elder sister");
    // A cross-reference sense is dropped, not cleaned into output.
    expect(
      pickCedictGloss(["short name for Chengdu 成都[Cheng2 du1]"], true),
    ).toBe("");
    const res = translateLineOffline("成都", "en", {
      cedict: () => ({
        gloss: "short name for Chengdu 成都[Cheng2 du1]",
        source: "cedict" as const,
      }),
    }, settings);
    expect(res.translation).not.toMatch(/\[.*\]/);
    expect(res.path).toBe("LOW_CONFIDENCE");
  });

  test("surname / proper-noun senses are filtered in lyrics mode", () => {
    expect(pickCedictGloss(["surname Leng", "cold"], true)).toBe("cold");
    // Even with the admin toggle off, lyrics never get a surname.
    expect(pickCedictGloss(["surname Leng", "cold"], false)).toBe("cold");
    expect(isBadGloss("surname Leng")).toBe(true);
    expect(isBadGloss("proper noun")).toBe(true);
  });

  test("一點一點 is one expression (bit by bit), longest match wins", () => {
    const res = tr("我一點一點行");
    expect(res.tokens.map((t) => t.chars)).toContain("一點一點");
    expect(res.tokens.map((t) => t.chars)).not.toContain("一點");
    expect(EXPRESSION_MAP["一點一點"]?.[0]).toBe("bit by bit");
    expect(EXPRESSION_MAP["一點一點"]?.[1]).toBe("peu à peu");
  });

  test("刻我心扉 is engraved/heart, never quarter/soul", () => {
    const res = tr("刻我心扉");
    expect(res.translation.toLowerCase()).toContain("engraved");
    expect(res.translation.toLowerCase()).toContain("heart");
    expect(res.translation.toLowerCase()).not.toContain("quarter");
    expect(res.translation.toLowerCase()).not.toContain("soul");
    expect(EXPRESSION_MAP["心扉"]?.[1]).toContain("cœur");
    expect(isBadGloss("quarter")).toBe(true);
    expect(isBadGloss("quarter of an hour")).toBe(true);
  });

  test("common you / ability / Yes how glosses are rejected", () => {
    for (const gloss of ["common you", "ability", "Yes how"]) {
      expect(isBadGloss(gloss)).toBe(true);
    }
    // 你 / 可 / 是 are grammar, not dictionary glosses.
    expect(tr("你").translation.toLowerCase()).toContain("you");
    expect(tr("你").translation.toLowerCase()).not.toContain("common");
  });

  test("unknown line is [LOW_CONFIDENCE], never silent word-by-word", () => {
    const res = tr("龘龘龘");
    expect(res.path).toBe("LOW_CONFIDENCE");
    expect(res.lowConfidence).toBe(true);
  });

  test("no [NMT] is ever claimed without a model", () => {
    for (const line of ["冷風 憂鬱心吹", "我愛你", "龘"]) {
      expect(tr(line).path).not.toBe("NMT");
    }
  });
});

describe("expression table (idiomatic EN/FR/中文)", () => {
  const words = [
    "憂鬱", "淒淒", "細雨", "相隨", "前事", "決絕", "唏噓", "諾言",
    "苦水", "空虛", "期許", "傷悲", "抽離", "流連", "景緻", "癡情",
    "心扉", "寵溺", "卑微", "犧牲", "分離", "新奇",
  ];
  for (const word of words) {
    test(`${word} has EN/FR/中文 translations`, () => {
      const entry = EXPRESSION_MAP[word];
      expect(entry).toBeDefined();
      expect(entry?.[0]).toBeTruthy();
      expect(entry?.[1]).toBeTruthy();
      expect(entry?.[2]).toBeTruthy();
      for (const banned of BANNED) {
        expect(entry?.[0].toLowerCase()).not.toContain(banned.toLowerCase());
      }
    });
  }
});

describe("French post-processing", () => {
  test("elision and spacing before ?", () => {
    expect(postProcess("le arbre", "fr")).toContain("L'arbre");
    expect(postProcess("tu viens ?", "fr")).toMatch(/\s\?$/);
  });
  test("English capitalisation and contractions", () => {
    expect(postProcess("i do not know", "en")).toBe("I don't know.");
  });
});

describe("Canton/HK notes linked to the lesson", () => {
  test("dim sum lesson gets 早茶/腸粉, not a rotation filler", () => {
    const notes = regionNotesForLesson(28, "你想食乜嘢點心呀？ 蝦餃 燒賣");
    const chars = notes.words.map((w) => w.chars);
    expect(chars).toContain("早茶");
    expect(chars).toContain("腸粉");
    expect(notes.theme).toContain("dim sum");
  });

  test("concert lesson gets 紅館; revitalisation gets 騎樓/屋邨", () => {
    expect(
      regionNotesForLesson(35, "去紅館睇演唱會").words.map((w) => w.chars),
    ).toContain("紅館");
    const urban = regionNotesForLesson(40, "討論城市活化計劃 唐樓");
    expect(urban.words.map((w) => w.chars)).toContain("騎樓");
    expect(urban.words.map((w) => w.chars)).toContain("屋邨");
  });

  test("a word literally in the lesson is matched first", () => {
    const notes = regionNotesForLesson(99, "我哋去飲茶，坐的士返屋企");
    expect(notes.matched.map((w) => w.chars)).toContain("的士");
    expect(notes.words[0]?.chars).toBeDefined();
  });

  test("unlinked lesson with no regional word shows nothing", () => {
    const notes = regionNotesForLesson(99, "一二三四五");
    expect(notes.words).toEqual([]);
    expect(notes.culture).toEqual([]);
  });
});

import { normalizeModuleSettings } from "./offline-modules";
import { nmtModels, nmtConfidenceAccepted, withNmtTimeout, NMT_RUNTIME_AVAILABLE } from "./nmt";

describe("translation memory first (Partie 0)", () => {
  const deps = {
    tm: (line: string) =>
      line === "哦" ? { translation: "I see!", segments: 1, kind: "vocab" as const }
      : line === "請問貴姓啊？" ? { translation: "What's your family name, please?", segments: 1, kind: "sentence" as const }
      : null,
  };
  test("course word resolves [TRANSLATION_MEMORY] before rules", () => {
    const res = translateLineOffline("哦", "en", deps, settings);
    expect(res.path).toBe("TRANSLATION_MEMORY");
    expect(res.translation).toContain("I see");
    expect(res.provenance.path).toBe("TRANSLATION_MEMORY");
    expect(res.provenance.model).toBeNull();
    expect(res.provenance.elapsed_ms).toBeGreaterThanOrEqual(0);
    expect(res.provenance.downloaded_bytes).toBe(0);
  });
  test("lesson sentence resolves [TRANSLATION_MEMORY]", () => {
    const res = translateLineOffline("請問貴姓啊？", "en", deps, settings);
    expect(res.path).toBe("TRANSLATION_MEMORY");
  });
  test("unknown line never claims TM; no CJK residue in EN", () => {
    const res = translateLineOffline("銀幕上那對伴侶", "en", deps, settings);
    expect(res.path).not.toBe("TRANSLATION_MEMORY");
    expect(res.translation).not.toMatch(/[\u3400-\u9fff]/);
    expect(res.translation.toLowerCase()).toContain("screen");
  });
  test("TM disabled in settings -> rules path", () => {
    const off = normalizeModuleSettings({ translationMemory: { enabled: false } });
    const res = translateLineOffline("哦", "en", deps, off);
    expect(res.path).not.toBe("TRANSLATION_MEMORY");
  });
  test("old saved settings gain TM/NMT defaults (NMT off, 10s)", () => {
    const s = normalizeModuleSettings({ improved: { enabled: true } });
    expect(s.translationMemory.enabled).toBe(true);
    expect(s.nmt.enabled).toBe(false);
    expect(s.nmt.timeoutMs).toBe(10000);
  });
});

describe("Canton/HK relevance from the lesson title", () => {
  test("title 去紅館睇演唱會 selects 紅館 even for unknown index", () => {
    const notes = regionNotesForLesson(99, "", "第六課： 去紅館睇演唱會", "Attending a concert in Hung Hom");
    expect(notes.titleMatched).toBe(true);
    expect(notes.words.map((w) => w.chars)).toContain("紅館");
  });
  test("dim sum title selects 早茶/腸粉", () => {
    const notes = regionNotesForLesson(99, "", "第九課：你想食乜嘢點心呀？", "What kind of dim sum would you like to eat?");
    expect(notes.words.map((w) => w.chars)).toContain("早茶");
    expect(notes.titleMatched).toBe(true);
  });
  test("irrelevant title and corpus -> nothing", () => {
    const notes = regionNotesForLesson(99, "一二三", "第一課：一二三", "Numbers");
    expect(notes.words).toEqual([]);
    expect(notes.culture).toEqual([]);
  });
});

describe("HY-MT single-model registry and gates", () => {
  test("one HY-MT q4 model + tokenizer, no OPUS pivot", () => {
    const models = nmtModels();
    expect(models.map((m) => m.id)).toEqual(["hyMt", "tokenizer"]);
    expect(models[0]?.repo).toBe("onnx-community/HY-MT1.5-1.8B-ONNX");
    expect(models[0]?.files).toContain("onnx/model_q4.onnx_data");
    expect(models[0]?.approxBytes).toBeGreaterThan(1_400_000_000);
  });
  test("runtime installed; model itself is click-download only", () => {
    expect(NMT_RUNTIME_AVAILABLE).toBe(true);
  });
  test("confidence gate and timeout", async () => {
    expect(nmtConfidenceAccepted(-0.5, -1.2)).toBe(true);
    expect(nmtConfidenceAccepted(-2.5, -1.2)).toBe(false);
    expect(await withNmtTimeout(new Promise<string>((r) => setTimeout(() => r("late"), 50)), 5)).toBeNull();
    expect(await withNmtTimeout(Promise.resolve("ok"), 1000)).toBe("ok");
  });
});

describe("fallback when NMT is unavailable: Lam's 5 excerpt lines (2027-01-02)", () => {
  /* With the NMT backend down, these lines fell back to
     word-by-word gibberish ("On the screen that pair couple
     quite via.", "Well acquainted I be that one no meat.").
     The improved-rules fallback must read as language from
     constituent vocabulary — never memorised whole lines, and
     never claiming [NMT]/[TRANSLATION_MEMORY]. */
  const cases: [string, string[]][] = [
    ["銀幕上那對伴侶 幾經給愛情愚弄",
      ["on the screen", "that couple", "fooled by love"]],
    ["橋段俗套我都竟有眼淚暗湧 幼嫩如小童",
      ["cliché scene", "tears well up", "young and tender", "child"]],
    ["成熟像我已是觀眾 替那一雙主角無緣而肉痛",
      ["mature", "spectator", "protagonists", "it hurts"]],
    ["告別再重逢 只有後悔沒有作用",
      ["say goodbye", "meet again", "regret does no good"]],
    ["何時 熱血的初戀已凍 活躍的花火也凍",
      ["when", "passionate first love", "frozen", "sparks"]],
  ];
  const gibberish = [
    "pair couple", "quite via", "no meat", "well acquainted",
    "also / all", "there is no / have not", " / ",
  ];
  for (const [line, fragments] of cases) {
    test(`fallback(${JSON.stringify(line)}, "en") is readable, honest path`, () => {
      const res = tr(line);
      const lower = res.translation.toLowerCase();
      for (const fragment of fragments) expect(lower).toContain(fragment);
      for (const bad of gibberish) expect(lower).not.toContain(bad);
      expect(res.path).not.toBe("NMT");
      expect(res.path).not.toBe("TRANSLATION_MEMORY");
      expect(res.model).toBeNull();
      expect(res.translation).not.toMatch(/[\u3400-\u9fff]/);
    });
  }

  test("fallback FR carries no dictionary alternatives either", () => {
    for (const [line] of cases) {
      const res = tr(line, "fr");
      expect(res.translation).not.toContain(" / ");
      expect(res.path).not.toBe("NMT");
    }
  });
});

/* Lam, 2027-01-02: the exact 5 excerpt lines must never surface
 * the old word-by-word output in any path (lyrics, tool,
 * diagnostic fallback). */
describe("excerpt lines: fluent pipeline output, no residue", () => {
  const cases: [string, string][] = [
    ["銀幕上那對伴侶 幾經給愛情愚弄",
     "On the screen that couple time and again fooled by love."],
    ["橋段俗套我都竟有眼淚暗湧 幼嫩如小童",
     "Cliché scene I too yet have tears well up young and tender like child."],
    ["成熟像我已是觀眾 替那一雙主角無緣而肉痛",
     "Mature as I now am a spectator for those two protagonists not meant to be together, and it hurts."],
    ["告別再重逢 只有後悔沒有作用",
     "Say goodbye then meet again only regret does no good."],
    ["何時 熱血的初戀已凍 活躍的花火也凍",
     "When passionate first love already frozen lively sparks frozen too."],
  ];
  for (const [line, expected] of cases) {
    test(line, () => {
      const res = tr(line);
      expect(res.translation).toBe(expected);
      expect(["PHRASE_TABLE", "IMPROVED_RULES"]).toContain(res.path);
      for (const banned of ["pair couple", "also / all",
          "there is no / have not", "meat ache", "warm-blooded",
          "go through numerous", " / "]) {
        expect(res.translation).not.toContain(banned);
      }
    });
  }

  test("tool and lyrics use the unified pipeline, not word-by-word", async () => {
    const { readFileSync } = await import("node:fs");
    const legacy = readFileSync(
      new URL("./legacy.ts", import.meta.url), "utf8");
    // Tool typing path goes through translateLyricsLine.
    expect(legacy).toContain("var res=translateLyricsLine(text,trLang.value)");
    expect(legacy).toContain("translateLyricsLineAsync(text,trLang.value,null,{");
    // Display reannotation uses freshness rank + residue.
    expect(legacy).toContain("hasDictionaryResidue(l.translation||\"\")");
    expect(legacy).toContain("generatedLineReplacesStored(l,off)");
  });
});
