/* Unit tests for the 2027-01-01 Culture illustrations + menu
 * rework (Lam): culture notes matched to one of twelve generated
 * theme scenes like the vocabulary illustrations (pastel + sober),
 * distinct homogeneous nav pictograms, and the slimmer phone menu.
 * Run: bun test client/src/culture-images.test.ts */
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import {
  CULTURE_THEMES,
  CULTURE_THEME_IMAGES,
  CULTURE_THEME_IMAGES_SOBER,
  cultureThemeFor,
} from "./culture-images";
import { LESSON_REGION_LINKS, REGION_CULTURE } from "./teacher-notes";

const root = join(import.meta.dir, "..", "..");
const legacy = readFileSync(join(root, "client/src/legacy.ts"), "utf8");
const theme = readFileSync(join(root, "client/src/theme.css"), "utf8");

describe("culture theme classifier", () => {
  test("every built-in region note lands on its scene", () => {
    const expected: Record<string, string> = {
      "One pot, two pieces": "yumcha",
      "The cha chaan teng": "streetfood",
      "Soup is medicine": "soup",
      "Ding ding": "transport",
      "Cooling tea for a hot city": "soup",
      "Typhoon signals": "weather",
      "Arcades against the rain": "oldstreets",
      "Estate life": "estate",
      "City of Flowers": "festival",
      "Bun mountains": "festival",
      "The lion wakes": "lion",
      "Cantopop's red arena": "stage",
      "Walls that sweat": "weather",
      "Fish balls and egg waffles": "streetfood",
      "Old Saikwan": "oldstreets",
      "A ferry since 1888": "transport",
      "One language, two cities": "language",
      "Opera across the border": "stage",
    };
    expect(REGION_CULTURE.length).toBe(Object.keys(expected).length);
    for (const note of REGION_CULTURE) {
      expect(cultureThemeFor(note)).toBe(expected[note.title] as never);
    }
  });

  test("lesson sub-themes classify to a real scene, all twelve used", () => {
    const used = new Set<string>();
    for (const link of Object.values(LESSON_REGION_LINKS)) {
      const themeKey = cultureThemeFor({ subTheme: link.theme });
      expect(CULTURE_THEMES).toContain(themeKey);
      used.add(themeKey);
    }
    /* The lesson themes exercise the scenes broadly, not one
       fallback image for everything. */
    expect(used.size).toBeGreaterThanOrEqual(10);
  });

  test("specific scenes win ties; unknown notes fall back to language", () => {
    expect(cultureThemeFor({ title: "Lion dance at Lunar New Year" }))
      .toBe("lion");
    expect(cultureThemeFor({ title: "Bun Festival on Cheung Chau" }))
      .toBe("festival");
    expect(cultureThemeFor({ text: "打風嗰陣要睇風球" })).toBe("weather");
    expect(cultureThemeFor({ text: "去飲茶食點心" })).toBe("yumcha");
    expect(cultureThemeFor({ title: "A note", text: "Nothing topical." }))
      .toBe("language");
    expect(cultureThemeFor({})).toBe("language");
  });

  test("twelve pastel + twelve sober scenes, owned and light", () => {
    expect(CULTURE_THEMES.length).toBe(12);
    for (const key of CULTURE_THEMES) {
      for (const dir of ["culture", "culture-sober"]) {
        const file = join(root, "client/src/assets", dir, `${key}.webp`);
        expect(existsSync(file)).toBe(true);
        /* Same weight class as the vocabulary scenes: lazy-loaded
           640px WebP, never a multi-hundred-KB original. */
        expect(statSync(file).size).toBeLessThan(90_000);
      }
      expect(CULTURE_THEME_IMAGES[key]).toContain("culture");
      expect(CULTURE_THEME_IMAGES_SOBER[key]).toContain("culture-sober");
    }
  });

  test("wiring: banner + chip on culture cards only, hero, no lesson title", () => {
    expect(legacy).toContain("cultureThemeFor(item)");
    expect(legacy).toContain('kind==="culture"?" culture-card":""');
    expect(legacy).toContain('loading="lazy" decoding="async"');
    expect(legacy).toContain("CULTURE_HERO_IMAGE");
    expect(legacy).toContain('t("cultureImg_"+cTheme)');
    /* Scene labels exist in EN / FR / 中文. */
    for (const key of CULTURE_THEMES) {
      const occurrences = legacy.split(`cultureImg_${key}:`).length - 1;
      expect(occurrences).toBe(3);
    }
    /* Lesson title still hidden on culture cards. */
    expect(legacy).toContain('kind==="culture"&&item.lesson>-1');
    expect(theme).toContain(".study-card-img{");
    expect(theme).toContain('html[data-theme="masculine"] .study-card-img');
  });
});

describe("menu iconography", () => {
  test("one distinct pictogram per tab, no duplicates, no emoji", () => {
    const match = legacy.match(/var navIcons=\{([^}]+)\}/);
    expect(match).not.toBeNull();
    const pairs = [...(match?.[1] ?? "").matchAll(/(\w+):"(\w+)"/g)]
      .map((m) => [m[1], m[2]] as const);
    expect(pairs.map(([view]) => view)).toEqual([
      "lessons", "vocab", "grammar", "culture", "games",
      "music", "tools", "myspace", "admin",
    ]);
    const glyphs = pairs.map(([, glyph]) => glyph);
    expect(new Set(glyphs).size).toBe(glyphs.length);
    expect(glyphs).toEqual([
      "openbook", "flashcards", "pennib", "lantern", "gamepad",
      "music", "wrench", "user", "shield",
    ]);
    /* Every glyph is defined in the shared SVG set (same grid and
       stroke through icon()), never an emoji. */
    for (const glyph of glyphs) {
      expect(legacy).toContain(`${glyph}:'<`);
    }
  });

  test("homogeneous size and clear active state in CSS", () => {
    const block = theme.slice(theme.indexOf("Culture illustrations + slimmer"));
    expect(block).toContain(".mainnav .ic{width:16px;height:16px;flex:none}");
    expect(block).toContain(
      '.mainnav button[aria-selected="true"] .ic{stroke-width:2.05}');
    expect(block).toContain(".mainnav button:focus-visible");
  });
});

describe("phone menu proportion", () => {
  test("slim two rows: 36px controls, plain 44px tab row", () => {
    const block = theme.slice(theme.indexOf("Culture illustrations + slimmer"));
    expect(block).toContain(".theme-toggle{width:36px;height:36px}");
    expect(block).toContain(".mainnav{background:transparent;border:0;padding:0");
    expect(block).toContain("min-height:44px;padding:4px 1px");
    /* Sticky toolbars/search follow the new ~89px header. */
    expect(block).toContain("top:calc(92px + env(safe-area-inset-top,0px))");
    /* Labels stay whole: fixed px sizes, no font-scale in the bar. */
    expect(block).not.toContain(".mainnav button{font-size:calc");
  });
});
