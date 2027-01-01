/* Loading / waiting labels: entirely in the selected language
 * (EN / FR / 中文), never mixed in one message. Covers the boot
 * placeholder (index.html), the React loading + start-error
 * screens (App.tsx + loading-text.ts) and the in-app loading
 * labels (legacy.ts dictionaries).
 * Run: bun test client/src/loading-text.test.ts */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { LOADING_TEXT, pickUiLang } from "./loading-text";

const read = (rel: string) =>
  readFileSync(new URL(rel, import.meta.url), "utf8");

describe("loading texts are single-language", () => {
  test("one complete message per language, no mixing", () => {
    expect(LOADING_TEXT.en.loading).toBe("Loading your lessons…");
    expect(LOADING_TEXT.fr.loading).toBe("Chargement de tes leçons…");
    expect(LOADING_TEXT.zh.loading).toBe("載入你嘅課程緊…");
    for (const lang of ["en", "fr", "zh"] as const) {
      const { loading, startFailed, reload } = LOADING_TEXT[lang];
      for (const text of [loading, startFailed, reload]) {
        expect(text).not.toContain(" / ");
        expect(text).not.toMatch(/Loading.*Chargement|Chargement.*Loading/);
      }
    }
    expect(LOADING_TEXT.fr.loading).not.toContain("Loading");
    expect(LOADING_TEXT.en.loading).not.toContain("Chargement");
    expect(LOADING_TEXT.zh.loading).not.toMatch(/Loading|Chargement/);
    expect(pickUiLang("fr")).toBe("fr");
    expect(pickUiLang("zh")).toBe("zh");
    expect(pickUiLang("en")).toBe("en");
    expect(pickUiLang(null)).toBe("en");
    expect(pickUiLang("xx")).toBe("en");
  });

  test("boot placeholder (index.html) uses the same single-language strings", () => {
    const html = read("../index.html");
    for (const lang of ["en", "fr", "zh"] as const)
      expect(html).toContain(LOADING_TEXT[lang].loading);
    expect(html).toContain('localStorage.getItem("cantonese-lang")');
    // No element shows two languages at once.
    expect(html).not.toMatch(/Loading your lessons…<br \/>Chargement/);
    expect(html).not.toContain("Loading your lessons…<br");
  });

  test("React loading / start-error screens render one language only", () => {
    const app = read("./App.tsx");
    expect(app).toContain("LOADING_TEXT[bootLang]");
    expect(app).toContain('localStorage.getItem("cantonese-lang")');
    expect(app).not.toContain("Chargement de tes leçons");
    expect(app).not.toContain("could not start. /");
    expect(app).not.toContain("Reload / Recharger");
  });

  test("in-app loading labels exist in all three languages, unmixed", () => {
    const legacy = read("./legacy.ts");
    for (const key of [
      "musicLoading",
      "lyricsLoading",
      "adminLyricsLoading",
      "duelsLoading",
      "antiBotLoading",
    ]) {
      const values = [
        ...legacy.matchAll(new RegExp(`${key}\\s*:\\s*"([^"]*)"`, "g")),
      ].map((m) => m[1]!);
      expect(values.length).toBe(3);
      const [en, fr, zh] = values as [string, string, string];
      expect(en).toContain("Loading");
      expect(en).not.toContain("Chargement");
      expect(fr).toContain("Chargement");
      expect(fr).not.toContain("Loading");
      expect(zh).toContain("載入");
      expect(zh).not.toMatch(/Loading|Chargement/);
    }
  });
});
