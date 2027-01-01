/* Changelog (What's new): structured news, major updates only —
 * one short entry per day, grouped by date, complete in
 * EN / FR / zh-CN, no QA report, no minor fixes / tweaks /
 * renames / internal items, no translator credit line.
 * Run: bun test client/src/changelog.test.ts */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { CHANGELOG, groupChangelogByDate } from "./changelog";

describe("changelog EN/FR/zh-CN, essentials only", () => {
  test("one entry per day, newest first, grouped by date", () => {
    const dates = CHANGELOG.map((e) => e.date);
    for (const date of dates) expect(date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(dates).toEqual([...new Set(dates)]);
    expect(dates).toEqual([...dates].sort().reverse());
    const groups = groupChangelogByDate(CHANGELOG);
    expect(groups.map((g) => g.date)).toEqual(dates);
    expect(groups.flatMap((g) => g.entries)).toEqual(CHANGELOG);
  });

  test("short: at most 4 brief items per entry, all three languages", () => {
    for (const entry of CHANGELOG) {
      expect(entry.en.items.length).toBeLessThanOrEqual(4);
      for (const lang of ["en", "fr", "zh"] as const) {
        expect(entry[lang].title.trim().length).toBeGreaterThan(0);
        expect(entry[lang].items.length).toBe(entry.en.items.length);
        for (const item of entry[lang].items) {
          expect(item.trim().length).toBeGreaterThan(0);
          expect(item.length).toBeLessThanOrEqual(180);
        }
      }
    }
  });

  test("no QA report, no rollback/cleanup history", () => {
    const all = JSON.stringify(CHANGELOG);
    expect(all).not.toContain("QA");
    expect(all).not.toContain("WEB-");
    expect(all.toLowerCase()).not.toContain("rollback");
    expect(all.toLowerCase()).not.toContain("cleanup");
    const legacy = readFileSync(new URL("./legacy.ts", import.meta.url), "utf8");
    expect(legacy).not.toContain('id="footer-qa"');
    expect(legacy).not.toContain("Rapport QA");
    expect(legacy).not.toContain("qaReportHTML");
  });

  test("essentials are there in the three languages", () => {
    const [guard, latest, lyrics, launch] = CHANGELOG;
    expect(guard!.date).toBe("2027-01-02");
    expect(guard!.en.items.join(" ")).toContain("guarded at every update");
    expect(guard!.fr.items.join(" ")).toContain("protégés à chaque mise à jour");
    expect(guard!.zh.items.join(" ")).toContain("受到保护");
    expect(latest!.en.items.join(" ")).toContain("Duels");
    expect(latest!.fr.items.join(" ")).toContain("Duels");
    expect(latest!.zh.items.join(" ")).toContain("对决");
    expect(lyrics!.en.items.join(" ")).toContain("offline");
    expect(lyrics!.fr.items.join(" ")).toContain("hors ligne");
    expect(lyrics!.zh.items.join(" ")).toContain("离线");
    expect(launch!.en.items.join(" ")).toContain("41 lessons");
    expect(launch!.fr.items.join(" ")).toContain("41 leçons");
    expect(launch!.zh.items.join(" ")).toContain("41 节课");
  });

  test("major updates only: no minor fixes, tweaks, renames, internal items", () => {
    const all = JSON.stringify(CHANGELOG);
    for (const minor of [
      "renamed", "renomm", "改名", "logo", "标志", "A−/A+", "slim menu",
      "menu fin", "avatar", "头像", "scroll", "滚动", "auto-start",
      "démarrage auto", "background playback", "arrière-plan",
      "illustrated", "illustrée", "配图", "search bar", "barre de recherche",
      "搜索栏", "steel blue", "bleu acier", "钢蓝", "粉紅",
    ])
      expect(all.toLowerCase()).not.toContain(minor.toLowerCase());
    // The rule is written in the data file so minor updates stay out.
    const source = readFileSync(new URL("./changelog.ts", import.meta.url), "utf8");
    expect(source).toContain("major updates only");
    expect(source).toContain("Minor fixes, small UI tweaks, renames and internal items are NOT");
  });

  test("no translator credit line anywhere in the shipped strings", () => {
    const all = JSON.stringify(CHANGELOG);
    for (const file of ["./course-data.ts", "./legacy.ts", "./changelog.ts"]) {
      const source = readFileSync(new URL(file, import.meta.url), "utf8");
      expect(source).not.toContain("LEUNG");
      expect(source).not.toContain("M. LAI");
      expect(source).not.toContain("translated with");
      expect(source).not.toContain("traduit avec");
      expect(source).not.toContain("一齊翻譯");
    }
    expect(all).not.toContain("LEUNG");
  });

  test("zh version is Simplified Chinese (zh-CN)", () => {
    const zhText = CHANGELOG.map((e) => e.zh.title + e.zh.items.join("")).join("");
    expect(zhText).toContain("离线工具");
    for (const marker of ["唔", "嘅", "咗", "喺", "冇", "俾"])
      expect(zhText).not.toContain(marker);
  });
});
