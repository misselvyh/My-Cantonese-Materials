/* Mobile browser / system bar colour follows the active theme:
 * Rose Light/Dark rose-tinted, Steel Blue Light/Dark steel/slate,
 * never a pink bar over a blue theme. Dynamic meta theme-color
 * (boot script + applyTheme on every change, no reload), manifest
 * without a hard-coded pink.
 * Run: bun test client/src/theme-bar.test.ts */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const read = (rel: string) =>
  readFileSync(new URL(rel, import.meta.url), "utf8");

const BAR = {
  light: "#fff6f8",
  dark: "#1e1219",
  masculine: "#10161d",
  "masculine-light": "#eef2f5",
} as const;

describe("mobile bar colour follows the theme", () => {
  test("bar colours are each theme's page background (--bg)", () => {
    const css = read("./theme.css");
    for (const [theme, color] of Object.entries(BAR)) {
      const block = css.match(
        new RegExp(`html\\[data-theme="${theme}"\\]\\{[\\s\\S]*?--bg:(${color})`),
      );
      expect(block, theme).not.toBeNull();
    }
    // Steel Blue bars carry no pink/red channel dominance.
    for (const color of [BAR.masculine, BAR["masculine-light"]]) {
      const [r, g, b] = [1, 3, 5].map((i) =>
        parseInt(color.slice(i, i + 2), 16),
      ) as [number, number, number];
      expect(b).toBeGreaterThanOrEqual(r);
      expect(g).toBeGreaterThanOrEqual(r);
    }
  });

  test("applyTheme updates the meta in place on every change", () => {
    const legacy = read("./legacy.ts");
    for (const [theme, color] of Object.entries(BAR))
      expect(legacy).toContain(
        theme.includes("-") ? `"${theme}":"${color}"` : `${theme}:"${color}"`,
      );
    const apply = legacy.slice(legacy.indexOf("function applyTheme()"));
    expect(apply.slice(0, 1200)).toContain(
      "document.querySelector('meta[name=\"theme-color\"]')",
    );
    expect(apply.slice(0, 1200)).toContain('removeAttribute("media")');
    expect(apply.slice(0, 1200)).toContain(
      'barMeta.setAttribute("content",THEME_BAR_COLORS[choice]',
    );
  });

  test("boot: one meta, no media query, set from the saved theme", () => {
    const html = read("../index.html");
    const metas = html.match(/<meta name="theme-color"[^>]*>/g) ?? [];
    expect(metas.length).toBe(1);
    expect(metas[0]).not.toContain("media=");
    expect(metas[0]).toContain(`content="${BAR.light}"`);
    for (const color of Object.values(BAR)) expect(html).toContain(color);
    expect(html).toContain('document.querySelector(\'meta[name="theme-color"]\')');
  });

  test("manifest has no hard-coded pink bar colour", () => {
    const manifest = JSON.parse(
      read("../../cloudflare/public/manifest.webmanifest"),
    ) as { theme_color: string; background_color: string };
    expect(manifest.theme_color).toBe(BAR.light);
    expect(manifest.background_color).toBe(BAR.light);
    expect(JSON.stringify(manifest)).not.toContain("#e7548c");
  });
});
