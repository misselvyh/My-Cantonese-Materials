/* Lyrics module rebuilt from scratch (Lam, 2026-12-31:
 * "Modules lyrics (public / admin) corrompu, reprendre à 0").
 * These tests exercise the module's real functions (display
 * HTML, annotation alignment, save merge, Bing URL) instead of
 * only matching strings in legacy.ts, plus structural guards on
 * the wiring: spec order in the Music modal, Bing before Add,
 * no global draft cache, deletion tombstone on the server.
 * Run: bun test client/src/lyrics-module.test.ts */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  alignEditorLines,
  bingLyricsButtonHTML,
  bingLyricsUrl,
  lyricsCopyText,
  lyricsDisplayHTML,
  mergeAnnotationsForSave,
  supJyut,
  type LyricsLabels,
} from "./lyrics-module";

const root = join(import.meta.dir, "..", "..");
const legacy = readFileSync(join(root, "client/src/legacy.ts"), "utf8");
const moduleSrc = readFileSync(
  join(root, "client/src/lyrics-module.ts"),
  "utf8",
);
const actions = readFileSync(join(root, "server/src/actions.ts"), "utf8");

const labels: LyricsLabels = {
  lyrics: "Lyrics",
  lyricsNone: "No lyrics added for this song yet.",
  lyricsLoading: "Loading the lyrics…",
  lyricsLoadFailed: "The lyrics could not be loaded.",
  lyricsPreparing: "Annotation incomplete.",
  retry: "Retry",
  showJyut: "Jyutping",
  showChars: "Chinese characters",
  copyLyrics: "Copy lyrics",
  showTrans: "Translation",
  lyricsVocab: "Vocabulary",
  teacherNote: "Teacher's note",
  lowConfidence: "Low confidence",
  confidence: (n) => `Confidence ${n}%`,
  regionLabel: (code) => code || "No region",
  showRegion: true,
  showLowConfidence: true,
  bingSearch: "Search Bing (artist + title)",
  addLyrics: "Add the lyrics",
  editLyrics: "Edit the lyrics",
  saveLyrics: "Save the lyrics",
  deleteLyrics: "Delete the lyrics",
  confirmDelete: "Confirm?",
  cancel: "Cancel",
  placeholder: "Paste the lyrics…",
  emptyText: "Paste the lyrics first.",
  existingLoaded: "Existing lyrics loaded into the editor.",
  regenerate: "Regenerate",
  regenerated: "Regenerated.",
  editorLang: "Annotation language",
  editorDetails: "Jyutping, translation and notes, line by line",
  transcription: "Jyutping transcription",
  translation: "Translation",
  note: "Teacher's note",
  noteRegion: "Note region",
  editVocab: "Key vocabulary (editable)",
  addVocab: "Add a vocabulary word",
  removeVocab: "Remove",
  annotating: "Saving…",
  saved: "Lyrics saved.",
  savedIncomplete: "Lyrics saved, annotation incomplete.",
  deleted: "Lyrics deleted.",
  searchIcon: "<svg></svg>",
};

const prefs = {
  lyricsChars: true,
  lyricsJyut: true,
  lyricsTrans: true,
  lyricsVocab: true,
  lyricsNotes: true,
};

describe("public display: characters, jyutping, translation, note", () => {
  const data = {
    exists: true,
    title: "痴情才卑微",
    artist: "邓岳章",
    text: "冷風憂鬱心吹\n愛你",
    lines: [
      {
        chars: "冷風憂鬱心吹",
        jyut: "laang5 fung1 jau1 wat1 sam1 ceoi1",
        translation: "A cold wind blows through my heart",
        note: "憂鬱 = melancholy",
        path: "IMPROVED_RULES",
      },
      {
        chars: "愛你",
        jyut: "ngoi3 nei5",
        translation: "I love you",
        note: "",
        path: "TRANSLATION_MEMORY",
      },
    ],
    vocab: [
      { chars: "憂鬱", jyut: "jau1 wat1", meaning: "melancholy" },
    ],
  };

  test("all four layers render, in order, with toggles", () => {
    const html = lyricsDisplayHTML(data, prefs, labels);
    expect(html).toContain("冷風憂鬱心吹");
    expect(html).toContain("laang⁵ fung¹");
    expect(html).toContain("A cold wind blows through my heart");
    expect(html).toContain("Teacher&#39;s note");
    expect(html).toContain("憂鬱 = melancholy");
    expect(html).toContain("ngoi³ nei⁵"); // literary reading kept
    expect(html.indexOf("lyrics-chars")).toBeLessThan(
      html.indexOf("lyrics-jyut"),
    );
    expect(html.indexOf("lyrics-jyut")).toBeLessThan(
      html.indexOf("lyrics-tr"),
    );
    expect(html.indexOf("lyrics-tr")).toBeLessThan(
      html.indexOf("lyrics-tnote"),
    );
    for (const pref of [
      "lyricsChars",
      "lyricsJyut",
      "lyricsTrans",
      "lyricsVocab",
      "lyricsNotes",
    ])
      expect(html).toContain(`data-lyrics-pref="${pref}"`);
    expect(html).toContain("憂鬱");
  });

  test("translation-path codes are never rendered as badges", () => {
    const html = lyricsDisplayHTML(data, prefs, labels);
    expect(html).not.toContain("IMPROVED_RULES");
    expect(html).not.toContain("TRANSLATION_MEMORY");
    expect(html).not.toContain("[PHRASE_TABLE]");
    expect(moduleSrc).not.toContain("translationPathBadge");
  });

  test("toggles hide their layer; no lyrics shows the empty state", () => {
    const html = lyricsDisplayHTML(
      data,
      { ...prefs, lyricsJyut: false, lyricsTrans: false },
      labels,
    );
    expect(html).not.toContain("lyrics-jyut");
    expect(html).not.toContain("lyrics-tr");
    expect(html).toContain("冷風憂鬱心吹");
    expect(lyricsDisplayHTML(null, prefs, labels)).toContain(
      "No lyrics added",
    );
  });

  test("supJyut superscripts tone numbers only", () => {
    expect(supJyut("ngoi3 nei5 SOS")).toBe("ngoi³ nei⁵ SOS");
  });
});

describe("no lyrics yet: Bing search artist + title", () => {
  test("URL carries artist, title and 歌詞 lyrics", () => {
    const url = bingLyricsUrl("痴情才卑微", "邓岳章");
    expect(url.startsWith("https://www.bing.com/search?q=")).toBe(true);
    expect(decodeURIComponent(url)).toContain("邓岳章 痴情才卑微 歌詞 lyrics");
  });

  test("button is a new-tab link labelled with artist + title", () => {
    const html = bingLyricsButtonHTML("痴情才卑微", "邓岳章", "btn light", labels);
    expect(html).toContain('target="_blank"');
    expect(html).toContain("Search Bing (artist + title)");
    expect(html).toContain("邓岳章 · 痴情才卑微");
    expect(bingLyricsButtonHTML("", "", "btn", labels)).toBe("");
  });
});

describe("editor alignment and save merge (translations untouched)", () => {
  const stored = {
    lines: [
      { chars: "愛你", jyut: "ngoi3 nei5", translation: "I love you", note: "" },
      { chars: "愛你", jyut: "ngoi3 nei5", translation: "I love you (chorus)", note: "repeat" },
    ],
    vocab: [{ chars: "愛", jyut: "ngoi3", meaning: "to love" }],
  };

  test("repeated lines keep their own annotation, in order", () => {
    const lines = alignEditorLines("愛你\n新行\n愛你", stored);
    expect(lines[0]?.translation).toBe("I love you");
    expect(lines[1]?.chars).toBe("新行");
    expect(lines[1]?.translation).toBe("");
    expect(lines[2]?.translation).toBe("I love you (chorus)");
  });

  test("unchanged text saves the stored annotation verbatim", () => {
    const generated = {
      en: {
        lines: [
          { chars: "愛你", jyut: "oi3 nei5", translation: "GENERATED", note: "" },
          { chars: "愛你", jyut: "oi3 nei5", translation: "GENERATED", note: "" },
        ],
        vocab: [],
      },
    };
    const merged = mergeAnnotationsForSave({
      text: "愛你\n愛你",
      originalText: "愛你\n愛你",
      current: { en: stored },
      generated,
    });
    expect(merged.en?.lines[0]?.translation).toBe("I love you");
    expect(merged.en?.lines[0]?.jyut).toBe("ngoi3 nei5");
    expect(merged.en?.lines[1]?.translation).toBe("I love you (chorus)");
    expect(merged.en?.vocab[0]?.meaning).toBe("to love");
  });

  test("changed text regenerates but keeps manual edits", () => {
    const current = {
      en: {
        lines: [
          {
            chars: "愛你",
            jyut: "ngoi3 nei5",
            translation: "My manual translation",
            note: "manual note",
            edited: true,
          },
        ],
        vocab: stored.vocab,
      },
    };
    const generated = {
      en: {
        lines: [
          { chars: "愛你", jyut: "oi3 nei5", translation: "GENERATED", note: "" },
          { chars: "新行", jyut: "san1 hang4", translation: "New line", note: "" },
        ],
        vocab: [],
      },
    };
    const merged = mergeAnnotationsForSave({
      text: "愛你\n新行",
      originalText: "愛你",
      current,
      generated,
    });
    expect(merged.en?.lines[0]?.translation).toBe("My manual translation");
    expect(merged.en?.lines[0]?.path).toBe("MANUAL");
    expect(merged.en?.lines[1]?.translation).toBe("New line");
    expect(merged.en?.vocab[0]?.meaning).toBe("to love");
  });
});

describe("wiring: spec order, no corruption paths left", () => {
  test("Music modal: display first, then admin section", () => {
    const modal = legacy.slice(
      legacy.indexOf('id="lyrics-panel"'),
      legacy.indexOf('id="lyrics-panel"') + 1400,
    );
    expect(modal.indexOf('id="lyrics-display"')).toBeGreaterThan(-1);
    expect(modal.indexOf('id="lyrics-admin"')).toBeGreaterThan(
      modal.indexOf('id="lyrics-display"'),
    );
    expect(legacy).not.toContain("lyricsAdminHint");
    expect(legacy).not.toContain("lyricsEditorHint");
  });

  test("Music admin: existing = edit form; none = Bing then Add button", () => {
    const start = legacy.indexOf("function renderLyricsAdmin");
    const admin = legacy.slice(start, start + 5200);
    expect(admin).toContain("bingLyricsBtn(currentTitle,currentArtist");
    expect(admin).toContain('id="lyrics-add-open"');
    expect(admin.indexOf("bingLyricsBtn")).toBeLessThan(
      admin.indexOf('id="lyrics-add-open"'),
    );
    expect(admin).toContain("mountLyricsEditor(");
    expect(admin).toContain("seedText:lyricsData.text");
    // A mounted editor is never remounted while typing.
    expect(admin).toContain("lyricsEditorHandle.isDirty()");
  });

  test("Admin modal: Bing before the form, preview after it", () => {
    const start = legacy.indexOf("function paintEditor()");
    const modal = legacy.slice(start, start + 4200);
    expect(modal.indexOf("bingLyricsBtn(song.title")).toBeGreaterThan(-1);
    expect(modal.indexOf("bingLyricsBtn(song.title")).toBeLessThan(
      modal.indexOf('id="admin-lyrics-editor-mount"'),
    );
    expect(modal.indexOf('id="admin-lyrics-editor-mount"')).toBeLessThan(
      modal.indexOf('id="admin-lyrics-preview"'),
    );
    // List and modal repaint independently.
    expect(legacy).toContain('id="admin-lyrics-modal-root"');
  });

  test("no global per-song draft cache, no fake save progress", () => {
    expect(legacy).not.toContain("lyricsEditorDrafts");
    expect(legacy).not.toContain("lyricsSaveProgress");
    expect(moduleSrc).toContain("seedDirty");
    expect(moduleSrc).toContain("onDraftChange");
  });

  test("editor keeps per-line jyutping / translation / note fields", () => {
    for (const marker of [
      "data-le-text",
      "data-le-jyut",
      "data-le-trans",
      "data-le-note",
      "data-le-save",
      "data-le-delete",
      "data-le-regenerate",
    ])
      expect(moduleSrc).toContain(marker);
  });

  test("lyrics state is initialised before the first track is applied", () => {
    // setMeta() calls prefetchSongLyrics() for the first playlist
    // track during renderMusic; the cache it reads must exist.
    const init = legacy.indexOf("var lyricsCache={}");
    const apply = legacy.indexOf(
      "applyPlaylistTracks(preloadedPlaylistTracks())",
    );
    expect(init).toBeGreaterThan(-1);
    expect(apply).toBeGreaterThan(init);
  });

  test("server: deletion is a tombstone, reads report it", () => {
    expect(actions).toContain("deletedVideoIds");
    expect(actions).toContain("Tombstone: the administrator deleted");
    const del = actions.slice(
      actions.indexOf("adminDeleteSongLyrics: defineAction"),
      actions.indexOf("adminDeleteSongLyrics: defineAction") + 1600,
    );
    expect(del).toContain('lyricsText: ""');
    expect(del).not.toContain(".delete(schema.songLyrics)");
    // Bundled snapshot fallback only when not deleted.
    expect(legacy).toContain("res.deleted");
    expect(legacy).toContain("bundledLyricsData(videoId)");
  });
});

describe("low confidence: hidden from learners, kept for admin (2027-01-01)", () => {
  const data = {
    exists: true,
    title: "摘錄",
    artist: "",
    text: "橋段俗套我都竟有眼淚暗湧 幼嫩如小童\n成熟像我已是觀眾 替那一雙主角無緣而肉痛",
    lines: [
      {
        chars: "橋段俗套我都竟有眼淚暗湧 幼嫩如小童",
        jyut: "kiu4 dyun6 zuk6 tou3",
        translation: "This cliché scene, yet tears well up.",
        note: "",
        confidence: 0.62,
        lowConfidence: true,
        path: "IMPROVED_RULES",
      },
      {
        chars: "成熟像我已是觀眾 替那一雙主角無緣而肉痛",
        jyut: "sing4 suk6 zoeng6 ngo5",
        translation: "Mature as I am, now a spectator.",
        note: "",
        confidence: 0.68,
        lowConfidence: true,
        path: "IMPROVED_RULES",
      },
    ],
    vocab: [],
  };

  test("learner display: no 'low confidence', no 'check this line', no %", () => {
    const html = lyricsDisplayHTML(data, prefs, labels);
    const lower = html.toLowerCase();
    expect(lower).not.toContain("low confidence");
    expect(lower).not.toContain("check this line");
    expect(html).not.toContain("62%");
    expect(html).not.toContain("68%");
    expect(html).not.toContain("lyrics-low-badge");
    // At most a neutral grey dot, without words.
    expect(html).toContain("lyrics-low-dot");
    // The translations themselves still show.
    expect(html).toContain("tears well up");
  });

  test("admin editor still shows the flag and confidence value", () => {
    const editor = moduleSrc.slice(
      moduleSrc.indexOf("function rowsHTML"),
      moduleSrc.indexOf("function statusHTML"),
    );
    expect(editor).toContain("labels.lowConfidence");
    expect(editor).toContain("labels.confidence");
    expect(editor).toContain("data-le-confidence");
    expect(editor).toContain("data-le-model");
  });
});

describe("save merge: generated NMT replaces stored rules (2027-01-01)", () => {
  const stored = {
    lines: [
      {
        chars: "銀幕上那對伴侶 幾經給愛情愚弄",
        jyut: "ngan4 mok6 soeng6",
        translation: "On the screen that pair couple go through numerous…",
        note: "",
        confidence: 0.71,
        lowConfidence: false,
        path: "IMPROVED_RULES",
      },
      {
        chars: "告別再重逢 只有後悔沒有作用",
        jyut: "gou3 bit6 zoi3 cung4 fung4",
        translation: "My manual translation",
        note: "",
        edited: true,
        path: "MANUAL",
      },
    ],
    vocab: [],
  };
  const generated = {
    en: {
      lines: [
        {
          chars: "銀幕上那對伴侶 幾經給愛情愚弄",
          jyut: "ngan4 mok6 soeng6",
          translation:
            "On the silver screen, that pair of lovers, so often fooled by love.",
          note: "",
          confidence: 0.83,
          lowConfidence: false,
          path: "NMT",
          model: "onnx-community/HY-MT1.5-1.8B-ONNX (q4)",
          elapsedMs: 4200,
          downloadedBytes: 1415000000,
        },
        {
          chars: "告別再重逢 只有後悔沒有作用",
          jyut: "gou3 bit6 zoi3 cung4 fung4",
          translation: "Farewell, then meeting again — regret alone is useless.",
          note: "",
          confidence: 0.8,
          lowConfidence: false,
          path: "NMT",
          model: "onnx-community/HY-MT1.5-1.8B-ONNX (q4)",
        },
      ],
      vocab: [],
    },
  };

  test("unchanged text: NMT line wins over stored rules, manual wins over NMT", () => {
    const text = "銀幕上那對伴侶 幾經給愛情愚弄\n告別再重逢 只有後悔沒有作用";
    const merged = mergeAnnotationsForSave({
      text,
      originalText: text,
      current: { en: stored },
      generated,
    });
    expect(merged.en?.lines[0]?.path).toBe("NMT");
    expect(merged.en?.lines[0]?.translation).toContain("silver screen");
    expect(merged.en?.lines[0]?.model).toContain("HY-MT1.5-1.8B-ONNX");
    expect(merged.en?.lines[1]?.translation).toBe("My manual translation");
  });
});

describe("characters toggle + copy button (Lam, 2027-01-01)", () => {
  const data = {
    exists: true,
    title: "愛是有限期",
    artist: "鄧岳章",
    text: "愛你",
    lines: [
      { chars: "愛你", jyut: "ngoi3 nei5", translation: "I love you",
        note: "literary reading" },
    ],
    vocab: [{ chars: "愛", jyut: "ngoi3", meaning: "to love" }],
  };
  test("hiding characters hides line and vocab characters only", () => {
    const html = lyricsDisplayHTML(
      data, { ...prefs, lyricsChars: false }, labels);
    expect(html).not.toContain("lyrics-chars");
    expect(html).not.toContain("愛你");
    expect(html).toContain("ngoi³ nei⁵");
    expect(html).toContain("I love you");
    expect(html).toContain('data-lyrics-pref="lyricsChars"');
    expect(html).toContain("data-lyrics-copy");
    expect(html).toContain("Copy lyrics");
  });
  test("copy text follows the visible layers", () => {
    const full = lyricsCopyText(data, prefs);
    expect(full).toContain("愛是有限期 — 鄧岳章");
    expect(full).toContain("愛你");
    expect(full).toContain("ngoi³ nei⁵");
    expect(full).toContain("I love you");
    const noChars = lyricsCopyText(
      data, { ...prefs, lyricsChars: false, lyricsNotes: false });
    expect(noChars).not.toContain("愛你");
    expect(noChars).not.toContain("literary reading");
    expect(noChars).toContain("ngoi³ nei⁵");
    expect(lyricsCopyText(null, prefs)).toBe("");
  });
  test("no framed empty box under public lyrics", () => {
    expect(legacy).toContain("box.innerHTML=exists?\"\"");
    expect(legacy).toContain("lyricsChars:lessonPrefs.lyricsChars!==false");
    expect(legacy).toContain("onCopied:function(ok)");
  });
});

describe("icon-only show/hide toggles (Lam, 2027-01-01)", () => {
  const data = {
    exists: true,
    title: "愛是有限期",
    artist: "鄧岳章",
    text: "愛你",
    lines: [
      { chars: "愛你", jyut: "ngoi3 nei5", translation: "I love you",
        note: "literary reading" },
    ],
    vocab: [{ chars: "愛", jyut: "ngoi3", meaning: "to love" }],
  };
  const theme = readFileSync(join(root, "client/src/theme.css"), "utf8");

  test("every toggle + copy is an SVG icon, no visible text, label kept", () => {
    const html = lyricsDisplayHTML(
      data, { ...prefs, lyricsJyut: false }, labels);
    const row = html.slice(
      html.indexOf("lyrics-toggles"), html.indexOf("lyrics-lines"));
    const buttons = [...row.matchAll(/<button[^>]*>(.*?)<\/button>/g)];
    expect(buttons.length).toBe(6); // 5 layers + copy
    const icons = new Set<string>();
    for (const [whole, inner] of buttons) {
      expect(whole).toContain("lyrics-icon-btn");
      expect(whole).toContain('aria-label="');
      expect(whole).toContain('title="');
      expect(inner).toContain("<svg");
      expect(inner).toContain('aria-hidden="true"');
      // icon only: nothing but the svg inside the button
      expect(inner!.replace(/<svg[\s\S]*?<\/svg>/, "").trim()).toBe("");
      const icon = /data-lyrics-icon="([^"]+)"/.exec(inner!)![1]!;
      icons.add(icon);
    }
    expect([...icons].sort()).toEqual([
      "copy", "lyricsChars", "lyricsJyut", "lyricsNotes",
      "lyricsTrans", "lyricsVocab",
    ]);
    // localized labels survive as accessible names
    expect(row).toContain('aria-label="Chinese characters"');
    expect(row).toContain('aria-label="Jyutping"');
    expect(row).toContain('aria-label="Translation"');
    expect(row).toContain('aria-label="Vocabulary"');
    expect(row).toContain('aria-label="Teacher&#39;s note"');
    expect(row).toContain('aria-label="Copy lyrics"');
    // pressed state still drives show/hide
    expect(row).toContain(
      'data-lyrics-pref="lyricsChars" aria-pressed="true"');
    expect(row).toContain(
      'data-lyrics-pref="lyricsJyut" aria-pressed="false"');
    expect(html).not.toContain("lyrics-jyut");
  });

  test("labels exist in EN / FR / 中文 in the host i18n", () => {
    for (const s of [
      "Chinese characters", "Caractères chinois", "漢字",
      "Copy lyrics", "Copier les paroles", "複製歌詞",
      "Teacher's note", "Note du professeur", "老師筆記",
    ]) expect(legacy).toContain(s);
  });

  test("44px targets, clear active/inactive, copy check feedback", () => {
    expect(theme).toContain(".lyrics-toggles .lyrics-icon-btn{flex:none;width:44px;height:44px;min-height:44px");
    expect(theme).toContain('.lyrics-icon-btn[aria-pressed="true"]');
    expect(theme).toContain('.lyrics-icon-btn[aria-pressed="false"] .lyrics-ic{opacity:.65}');
    expect(theme).toContain(".lyrics-copy.is-copied");
    expect(moduleSrc).toContain('copyBtn.classList.add("is-copied")');
    expect(moduleSrc).toContain('lyricsIconSVG("check")');
    // same grid/stroke as the app icon set, no emoji in the row
    expect(moduleSrc).toContain('stroke-width="1.7"');
  });
});
