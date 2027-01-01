/* Theme display names (Lam, 2027-01-01): colour + light/dark in
 * EN / FR / 中文 — Rose · Light/Dark, Steel Blue · Light/Dark —
 * with no feminine/masculine wording anywhere a theme is named
 * (toggle aria-label/title/toast, What's New). Internal ids
 * (light / dark / masculine / masculine-light), the toggle order
 * and saved preferences are unchanged.
 * Run: bun test client/src/theme-names.test.ts */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { CHANGELOG } from "./changelog";

const legacy = readFileSync(new URL("./legacy.ts", import.meta.url), "utf8");

const LABELS: Record<string, string[]> = {
  en: [
    'themeLight: "Theme: Rose · Light"',
    'themeDark: "Theme: Rose · Dark"',
    'themeMasculine: "Theme: Steel Blue · Dark"',
    'themeMasculineLight: "Theme: Steel Blue · Light"',
  ],
  fr: [
    'themeLight: "Thème : Rose · Clair"',
    'themeDark: "Thème : Rose · Sombre"',
    'themeMasculine: "Thème : Bleu acier · Sombre"',
    'themeMasculineLight: "Thème : Bleu acier · Clair"',
  ],
  zh: [
    'themeLight: "主題：粉紅 · 淺色"',
    'themeDark: "主題：粉紅 · 深色"',
    'themeMasculine: "主題：鋼藍 · 深色"',
    'themeMasculineLight: "主題：鋼藍 · 淺色"',
  ],
};

describe("theme names are colour + light/dark", () => {
  test("exact labels in EN, FR and 中文", () => {
    for (const labels of Object.values(LABELS))
      for (const label of labels) expect(legacy).toContain(label);
  });

  test("no feminine/masculine wording in any theme label", () => {
    // Displayed values only (the internal i18n keys keep their names).
    const values = [
      ...legacy.matchAll(
        /theme(?:Light|Dark|Masculine|MasculineLight): "([^"]*)"/g,
      ),
    ].map((m) => m[1]!);
    expect(values.length).toBe(12); // 4 themes × 3 languages
    for (const value of values)
      expect(value).not.toMatch(
        /féminin|masculin|feminine|masculine|sober|pastel|沉穩|男士|女士/i,
      );
  });

  test("What's New keeps major updates only: the theme rename is not announced", () => {
    const all = JSON.stringify(CHANGELOG);
    expect(all).not.toContain("Rose / Steel Blue · Light/Dark");
    expect(all).not.toContain("Rose / Bleu acier · Clair/Sombre");
    expect(all).not.toContain("粉紅 / 鋼藍 · 淺色/深色");
    expect(all).not.toMatch(/masculine themes|thèmes masculins|男性主题/i);
  });

  test("internal ids, toggle order and saved prefs unchanged", () => {
    expect(legacy).toContain(
      'var order=["light","dark","masculine","masculine-light"];',
    );
    expect(legacy).toContain(
      'choice==="masculine"?"themeMasculine":',
    );
    expect(legacy).toContain(
      'choice==="masculine-light"?"themeMasculineLight":"themeLight"',
    );
    expect(legacy).toContain(
      'return choice==="light"||choice==="dark"||choice==="masculine"',
    );
  });
});
