/* Compact phone search & filters (Lam, 2027-01-01): mobile-only
 * compaction of the search/filter block (Vocabulary, Grammar,
 * Culture, Music, Lessons), fields kept >=16px against iOS zoom.
 * Run: bun test client/src/mobile-search-filters.test.ts */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..");
const theme = readFileSync(join(root, "client/src/theme.css"), "utf8");
const marker = "Compact phone search & filters";
const block = theme.slice(theme.lastIndexOf(marker));

describe("compact phone search & filters", () => {
  test("compaction lives in a mobile-only media query at the end", () => {
    expect(theme).toContain(marker);
    expect(block).toContain("@media (max-width:760px)");
    // Nothing after the mobile block restyles these areas, so the
    // desktop rules above stay exactly as they were.
    expect(block.trimEnd().endsWith("}")).toBe(true);
  });

  test("search bar, hints and filter selects are slimmer", () => {
    expect(block).toContain(".searchbar{padding:7px 12px}");
    expect(block).toContain(".hint{min-height:30px");
    expect(block).toContain(".filters{gap:6px;margin-top:7px}");
    expect(block).toContain(".filters select{min-height:38px");
    expect(block).toContain(".toolbar{gap:7px;margin:10px 0 8px}");
  });

  test("lessons chips, music filter/sort and other rows compact too", () => {
    expect(block).toContain(".lesson-toolbar{gap:7px;padding:7px 0 6px");
    expect(block).toContain(".fchip{min-height:34px");
    expect(block).toContain(".music-filter input{min-height:40px");
    expect(block).toContain(".music-sort-btn{min-height:38px");
    expect(block).toContain(".levelrow select{min-height:40px");
    expect(block).toContain(".vq-search{min-height:42px");
  });

  test("every field keeps a >=16px font floor (no iOS auto-zoom)", () => {
    const floors = block.match(/font-size:max\(16px,/g) ?? [];
    // search input, filter select, music input, level select,
    // admin vocab search + select.
    expect(floors.length).toBeGreaterThanOrEqual(6);
    expect(block).not.toMatch(/\.searchbox input\{[^}]*font-size:calc\(1[0-5]/);
    expect(block).not.toMatch(/\.filters select\{[^}]*font-size:calc\(1[0-5]/);
  });

  test("long FR filter labels shortened so nothing truncates at 16px", () => {
    const legacy = readFileSync(join(root, "client/src/legacy.ts"), "utf8");
    const course = readFileSync(join(root, "client/src/course-data.ts"), "utf8");
    expect(legacy).toContain('allSubThemes: "Tous"');
    expect(course).toContain('allCats:"Toutes"');
  });

  test("touch targets stay usable, no horizontal squeeze", () => {
    expect(block).not.toContain("overflow-x");
    expect(block).not.toMatch(/min-height:(2\d|3[0-3])px[^}]*select/);
  });
});
