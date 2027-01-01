/* Logo + neutral game wording (Lam, 2027-01-01): a 粵-over-open-book
 * mark in the header/loading seal, pastel for the feminine themes
 * and sober steel-blue (no pink) for the masculine themes, favicon
 * and install icons; no third-party brand mention anywhere shipped.
 * Run: bun test client/src/logo.test.ts */
import { describe, expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const app = read("client/src/App.tsx");
const theme = read("client/src/theme.css");
const index = read("client/index.html");
const main = read("client/src/main.tsx");

describe("logo", () => {
  test("header and loading seals render the logo component", () => {
    expect(app).toContain("function Logo()");
    expect(app.match(/<Logo \/>/g)?.length).toBe(3);
    expect(app).toContain("粵");
    expect(theme).toContain(".seal.logo-seal svg{width:100%;height:100%");
  });

  test("pastel by default, sober steel-blue without pink in masculine themes", () => {
    expect(theme).toContain("--logo-2:#e7548c");
    const masculine = theme.slice(theme.lastIndexOf('html[data-theme="masculine"],html[data-theme="masculine-light"]'));
    expect(masculine).toContain("--logo-2:#35698a");
    expect(masculine).not.toContain("#e7548c");
    expect(masculine).not.toContain("#f278a8");
  });

  test("standalone SVG marks and install icons exist", () => {
    for (const rel of [
      "client/src/assets/logo.svg",
      "client/src/assets/logo-sober.svg",
      "cloudflare/public/favicon.svg",
      "cloudflare/public/icon-192.png",
      "cloudflare/public/icon-512.png",
      "cloudflare/public/apple-touch-icon.png",
      "cloudflare/public/manifest.webmanifest",
    ]) {
      expect(existsSync(join(root, rel)), rel).toBe(true);
    }
    expect(read("client/src/assets/logo.svg")).toContain("粵");
    expect(read("client/src/assets/logo-sober.svg")).not.toContain("#e7548c");
    const manifest = JSON.parse(read("cloudflare/public/manifest.webmanifest"));
    expect(manifest.name).toBe("My Cantonese Materials");
    expect(manifest.icons.length).toBeGreaterThanOrEqual(2);
  });

  test("favicon inline; install icons only on the public deployment", () => {
    expect(index).toContain('rel="icon" type="image/svg+xml" href="data:image/svg+xml,');
    expect(main).toContain("window.top === window.self");
    expect(main).toContain("/apple-touch-icon.png");
    expect(main).toContain("/manifest.webmanifest");
  });

  test("no third-party brand mention in shipped text", () => {
    const banned = ["nincha", "nese"].join("");
    for (const rel of [
      "client/src/course-data.ts",
      "client/src/changelog.ts",
      "client/src/legacy.ts",
      "client/src/App.tsx",
      "client/index.html",
      "space.json",
    ]) {
      expect(read(rel).toLowerCase(), rel).not.toContain(banned);
    }
    // Neutral replacement wording in the three languages.
    const course = read("client/src/course-data.ts");
    expect(course).toContain("playful rounds with spaced repetition");
    expect(course).toContain("manches ludiques avec répétition espacée");
    expect(course).toContain("間隔重複");
  });
});
