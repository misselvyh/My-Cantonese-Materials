/* Sober masculine themes: no pink left (Lam, 2027-01-01).
 * Buttons still showed a pink border/halo in the masculine themes:
 * hard-coded pink rgba() shadows and one pink gradient (admin tabs)
 * survived because only the --rose tokens were remapped to steel
 * blue. This guard simulates the CSS cascade for both masculine
 * themes on a light and a dark device, resolves the theme tokens,
 * and fails if any final declaration (border, outline, shadow,
 * halo, background, colour…) or custom property is pink. The
 * feminine pastel values must stay exactly as they were.
 * Run: bun test client/src/masculine-theme.test.ts */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..");
const theme = readFileSync(join(root, "client/src/theme.css"), "utf8");
const index = readFileSync(join(root, "client/index.html"), "utf8");

/* ---- pink detection (rose / magenta hues, incl. pale tints) ---- */
function isPink(r: number, g: number, b: number): boolean {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max === min) return false;
  const d = max - min;
  const sat = d / max;
  let hue = 0;
  if (max === r) hue = ((g - b) / d) % 6;
  else if (max === g) hue = (b - r) / d + 2;
  else hue = (r - g) / d + 4;
  hue = (hue * 60 + 360) % 360;
  if (hue >= 285 && hue <= 360 && sat > 0.08) return true;
  return r > b && b > g && hue >= 300 && sat > 0.03;
}
function pinksIn(value: string): string[] {
  const out: string[] = [];
  for (const m of value.matchAll(/#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b/g)) {
    let hex = m[1] ?? "";
    if (hex.length === 3) hex = [...hex].map((c) => c + c).join("");
    const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
    if (isPink(r ?? 0, g ?? 0, b ?? 0)) out.push("#" + hex.toLowerCase());
  }
  for (const m of value.matchAll(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/g)) {
    const [r, g, b] = [Number(m[1]), Number(m[2]), Number(m[3])];
    if (isPink(r, g, b)) out.push(`rgba(${r},${g},${b})`);
  }
  return out;
}

/* ---- minimal CSS cascade simulation ---- */
interface Rule {
  line: number;
  ctx: string[];
  sel: string;
  body: string;
  order: number;
}
function parseRules(css: string): Rule[] {
  const clean = css.replace(/\/\*[\s\S]*?\*\//g, (m) =>
    "\n".repeat(m.split("\n").length - 1),
  );
  const rules: Rule[] = [];
  const stack: { sel: string; line: number }[] = [];
  let buf = "";
  let bufLine = 1;
  let line = 1;
  let order = 0;
  for (const ch of clean) {
    if (ch === "\n") line++;
    if (ch === "{") {
      stack.push({ sel: buf.trim(), line: bufLine });
      buf = "";
      bufLine = line;
    } else if (ch === "}") {
      const top = stack.pop();
      const body = buf.trim();
      if (top && body && !top.sel.startsWith("@")) {
        rules.push({
          line: top.line,
          ctx: stack.map((s) => s.sel),
          sel: top.sel,
          body,
          order: ++order,
        });
      }
      buf = "";
      bufLine = line;
    } else {
      if (!buf.trim() && !" \t\r\n".includes(ch)) bufLine = line;
      buf += ch;
    }
  }
  return rules;
}
function splitSelectors(sel: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let cur = "";
  for (const c of sel) {
    if (c === "(" || c === "[") depth++;
    if (c === ")" || c === "]") depth--;
    if (c === "," && depth === 0) {
      parts.push(cur.trim());
      cur = "";
    } else cur += c;
  }
  if (cur.trim()) parts.push(cur.trim());
  return parts;
}
function specificity(sel: string): [number, number, number] {
  const ids = sel.match(/#[\w-]+/g)?.length ?? 0;
  const classes =
    (sel.match(/\.[\w-]+/g)?.length ?? 0) +
    (sel.match(/\[[^\]]+\]/g)?.length ?? 0) +
    (sel.match(/:(?!:)[\w-]+/g)?.length ?? 0);
  const elems =
    (sel.match(/(?:^|[\s>+~])([a-zA-Z][\w-]*)/g)?.length ?? 0) +
    (sel.match(/::[\w-]+/g)?.length ?? 0);
  return [ids, classes, elems];
}
function decls(body: string): [string, string][] {
  const out: [string, string][] = [];
  for (const part of body.split(";")) {
    const i = part.indexOf(":");
    if (i > 0) out.push([part.slice(0, i).trim(), part.slice(i + 1).trim()]);
  }
  return out;
}
type Key = [number, number, number, number];
const keyOf = (sel: string, order: number): Key => [
  ...specificity(sel),
  order,
];
const keyGte = (a: Key, b: Key) =>
  a[0] !== b[0]
    ? a[0] > b[0]
    : a[1] !== b[1]
      ? a[1] > b[1]
      : a[2] !== b[2]
        ? a[2] > b[2]
        : a[3] >= b[3];

function pinkOffenders(themeName: string, device: string): string[] {
  const rules = parseRules(theme);
  const applicable = (rule: Rule, sel: string): boolean => {
    for (const ctx of rule.ctx) {
      const flat = ctx.replace(/\s/g, "");
      if (flat.includes("prefers-color-scheme:dark") && device !== "dark")
        return false;
      if (flat.includes("prefers-color-scheme:light") && device !== "light")
        return false;
    }
    for (const m of sel.matchAll(/\[data-theme="([^"]+)"\]/g)) {
      const before = sel.slice(Math.max(0, (m.index ?? 0) - 5), m.index);
      if (before.includes(":not(")) {
        if (m[1] === themeName) return false;
      } else if (m[1] !== themeName) return false;
    }
    return true;
  };
  // Final custom-property values for this theme/device.
  const props = new Map<string, { key: Key; value: string; line: number }>();
  for (const rule of rules) {
    for (const sel of splitSelectors(rule.sel)) {
      if (!applicable(rule, sel)) continue;
      if (!/^(:root|html(\[data-theme="[^"]+"\])?)$/.test(sel)) continue;
      for (const [prop, value] of decls(rule.body)) {
        if (!prop.startsWith("--")) continue;
        const key = keyOf(sel, rule.order);
        const prev = props.get(prop);
        if (!prev || keyGte(key, prev.key))
          props.set(prop, { key, value, line: rule.line });
      }
    }
  }
  const resolve = (value: string): string => {
    let out = value;
    for (let i = 0; i < 3; i++) {
      const next = out.replace(
        /var\((--[\w-]+)(?:,([^)]*))?\)/g,
        (_m, name: string, fallback?: string) =>
          props.get(name)?.value ?? fallback ?? "",
      );
      if (next === out) break;
      out = next;
    }
    return out;
  };
  const offenders: string[] = [];
  for (const [prop, { value, line }] of props) {
    const pinks = pinksIn(resolve(value));
    if (pinks.length)
      offenders.push(`line ${line}: ${prop}: ${value} -> ${pinks.join(",")}`);
  }
  // Final declaration per selector + property.
  const final = new Map<
    string,
    { key: Key; value: string; line: number; sel: string; prop: string }
  >();
  for (const rule of rules) {
    for (const sel of splitSelectors(rule.sel)) {
      if (!applicable(rule, sel)) continue;
      const norm = sel
        .replace(new RegExp(`^html\\[data-theme="${themeName}"\\]\\s+`), "")
        .replace(new RegExp(`^html\\[data-theme="${themeName}"\\]$`), ":root");
      for (const [prop, value] of decls(rule.body)) {
        if (prop.startsWith("--")) continue;
        const key = keyOf(sel, rule.order);
        const id = norm + "|" + prop;
        const prev = final.get(id);
        if (!prev || keyGte(key, prev.key))
          final.set(id, { key, value, line: rule.line, sel: norm, prop });
      }
    }
  }
  for (const { value, line, sel, prop } of final.values()) {
    const pinks = pinksIn(resolve(value));
    if (pinks.length)
      offenders.push(
        `line ${line}: ${sel} { ${prop}: ${value} } -> ${pinks.join(",")}`,
      );
  }
  return offenders;
}

describe("masculine themes carry no pink", () => {
  for (const themeName of ["masculine", "masculine-light"]) {
    for (const device of ["light", "dark"]) {
      test(`${themeName} on a ${device} device: no pink border/outline/shadow/halo/accent`, () => {
        expect(pinkOffenders(themeName, device)).toEqual([]);
      });
    }
  }

  test("known regressions stay tokenised", () => {
    // Button halo, admin-tab gradient, hero glow: theme tokens,
    // never hard-coded pink outside feminine-scoped rules.
    expect(theme).toContain(
      ".btn{border-radius:999px;box-shadow:0 4px 14px color-mix(in srgb,var(--shadow-accent) 28%,transparent)}",
    );
    expect(theme).toContain("background:var(--grad-accent-bright)");
    for (const line of theme.split("\n")) {
      if (!/rgba\((199,58,115|231,84,140|166,43,94),/.test(line)) continue;
      const feminineScoped =
        line.includes('html[data-theme="light"]') ||
        line.includes('html[data-theme="dark"]') ||
        line.includes("--shadow:");
      expect(feminineScoped, line.trim()).toBe(true);
    }
  });

  test("feminine pastel values are unchanged, masculine ones are steel", () => {
    expect(theme).toContain("--shadow-accent:#c73a73");
    expect(theme).toContain("--shadow-accent-2:#e7548c");
    expect(theme).toContain("--shadow-accent-deep:#a62b5e");
    expect(theme).toContain(
      "--grad-accent-bright:linear-gradient(140deg,#f278a8,#e7548c)",
    );
    expect(theme).toContain('html[data-theme="masculine"]{--shadow-accent:#04080c');
    expect(theme).toContain(
      'html[data-theme="masculine-light"]{--shadow-accent:#1d4257',
    );
  });

  test("boot screen: dark-device pink never paints over masculine", () => {
    expect(index).toContain(
      'html:not([data-theme="light"]):not([data-theme="masculine"]):not([data-theme="masculine-light"]) .bootwrap p',
    );
    expect(index).toContain(
      'html[data-theme="masculine"] .bootseal { background: linear-gradient(140deg,#2e5f7a,#1d4257); }',
    );
  });
});
