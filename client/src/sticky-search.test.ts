/* Only the search bar stays fixed (Lam, 2027-01-01): in every
 * tab with a search, the sticky wrapper contains the search input
 * alone; heroes, hints, filters, chips, sorts, counters and lists
 * are scrolling siblings. Lyrics Chinese characters are shown by
 * default at every opening.
 * Run: bun test client/src/sticky-search.test.ts */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..");
const legacy = readFileSync(join(root, "client/src/legacy.ts"), "utf8");
const theme = readFileSync(join(root, "client/src/theme.css"), "utf8");
const app = readFileSync(join(root, "client/src/App.tsx"), "utf8");
const marker = "Only the search bar stays fixed";
const block = theme.slice(theme.lastIndexOf(marker));

function ordered(source: string, parts: string[]) {
  let at = -1;
  for (const part of parts) {
    const next = source.indexOf(part, at + 1);
    expect(next, part).toBeGreaterThan(at);
    at = next;
  }
}

describe("only the search bar is sticky, tab by tab", () => {
  test("one sticky wrapper per search input, no other search bars", () => {
    const searches = legacy.match(/type="search"/g) ?? [];
    const wrappers = legacy.match(/sticky-search/g) ?? [];
    // Lessons, Vocabulary, Grammar/Culture helper, Music,
    // Admin vocabulary, Admin lyrics, Admin error logs.
    expect(searches.length).toBe(7);
    expect(wrappers.length).toBe(searches.length);
    expect(legacy).not.toContain("lesson-toolbar");
  });

  test("Lessons: search sticks, filter chips and list scroll", () => {
    ordered(legacy, [
      'class="searchbar sticky-search lesson-searchbar"',
      'id="lesson-q" type="search"',
      'class="filter-chips lesson-filter-chips"',
      'class="vol-actions"',
      'id="lesson-list"',
    ]);
  });

  test("Vocabulary: hints, filters, lists, counter and results scroll", () => {
    ordered(legacy, [
      'class="searchbar sticky-search" id="searchbar"',
      'id="q" type="search"',
      'id="clear" aria-label="Clear">✕</button></div></div>',
      '<div class="hints">',
      '<div class="filters">',
      'id="lessonchip"',
      '<div class="lists-panel">',
      '<div class="toolbar">',
      'id="results"',
    ]);
  });

  test("Grammar and Culture: shared search-only bar, filters scroll", () => {
    expect(legacy).toContain(
      "return '<div class=\"searchbar sticky-search\"><div class=\"searchbox\">'",
    );
    ordered(legacy, [
      'studySearchHTML("grammar-q"',
      '<div class="filters">',
      'id="grammar-count"',
      'id="grammar-results"',
    ]);
    ordered(legacy, [
      'studySearchHTML("culture-q"',
      '<div class="filters">',
      'id="culture-count"',
      'id="culture-results"',
    ]);
  });

  test("Music: label, sort, counter and playlist scroll", () => {
    ordered(legacy, [
      'class="music-search-label"',
      'class="sticky-search music-searchbar"',
      'id="music-artist-filter"',
      '<div class="music-list-controls">',
      'class="music-sort-wrap"',
      'id="music-list-count"',
      'id="music-list"',
    ]);
  });

  test("Admin: vocabulary, lyrics and error-log searches stick alone", () => {
    ordered(legacy, [
      'class="sticky-search admin-searchbar"',
      'id="vq-q" type="search"',
      '<div class="vq-filters">',
      'id="vq-cat"',
      'id="vq-cefr"',
      'class="vq-chips"',
      'id="vq-count"',
      'id="vq-list"',
    ]);
    ordered(legacy, [
      'class="admin-search-label"',
      'class="sticky-search admin-searchbar"',
      'id="admin-lyrics-search"',
      'class="lyrics-filter-chips"',
      'class="admin-list"',
    ]);
    ordered(legacy, [
      'id="admin-logs-search"',
      'class="logs-filters"',
      'id="admin-logs-count"',
      'id="admin-logs-list"',
    ]);
  });

  test("CSS: sticky under the menu on desktop and phone, rest static", () => {
    expect(block).toContain(
      ".sticky-search{position:sticky;top:calc(60px + env(safe-area-inset-top,0px))",
    );
    expect(block).toContain("@media (max-width:1024px)");
    expect(block).toContain(
      ".sticky-search{top:calc(92px + env(safe-area-inset-top,0px))}",
    );
    expect(block).toContain(".controls,.lesson-foot{position:static}");
    for (const selector of [
      ".filters", ".filter-chips", ".hints", ".toolbar",
      ".music-list-controls", ".vq-filters", ".lyrics-filter-chips",
      ".levelrow", ".badges-filters",
    ]) {
      expect(block).not.toMatch(
        new RegExp(
          selector.replace(".", "\\.") + "[^{]*\\{[^}]*position:(sticky|fixed)",
        ),
      );
    }
    // Global menu and scroll buttons keep their fixed behaviour.
    expect(theme).toContain(".topbar{position:sticky;top:0");
    expect(theme).toContain(".scroll-nav{position:fixed");
  });
});

describe("lyrics Chinese characters shown by default", () => {
  test("defaults are on for a fresh learner", () => {
    expect(app).toContain("lyricsChars: true");
    expect(legacy).toContain("lyricsChars:true");
  });

  test("every opening re-enables them before rendering", () => {
    const open = legacy.slice(
      legacy.indexOf("function openLyricsModal()"),
      legacy.indexOf("if(lyricsToggle&&lyricsPanel)"),
    );
    ordered(open, [
      "if(lessonPrefs.lyricsChars!==true)",
      "lessonPrefs.lyricsChars=true; persist();",
      "lyricsPanel.hidden=false;",
      "renderLyricsDisplay();",
    ]);
  });

  test("the toggle can still hide them after opening", () => {
    expect(legacy).toContain(
      "onTogglePref:function(key){\n         lessonPrefs[key]=!lessonPrefs[key]; persist();",
    );
    expect(legacy).toContain(
      "lyricsChars:lessonPrefs.lyricsChars!==false",
    );
  });
});
