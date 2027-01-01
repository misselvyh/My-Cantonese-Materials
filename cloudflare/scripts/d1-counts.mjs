#!/usr/bin/env node
/* D1 row-count guard for deployments (Lam, 2027-01-02: restored
 * lyrics looked "erased" after a push).
 *
 * The deploy workflow runs:
 *   node cloudflare/scripts/d1-counts.mjs snapshot <file>
 *     …before migrations: record how many rows the live database
 *       holds (lyrics with text, accounts, learner progress,
 *       catalogue lessons).
 *   node cloudflare/scripts/d1-counts.mjs verify <file>
 *     …after `wrangler deploy`: recount and FAIL the job if any
 *       count went down. A deployment must never lose data; if it
 *       ever does (wrong database bound, destructive migration),
 *       the workflow goes red immediately instead of Lam finding
 *       out from the app.
 *
 * Counts only — no row content ever leaves the database.
 * WRANGLER_BIN / WRANGLER_TOML override for tests, as ensure-d1.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tomlPath = process.env.WRANGLER_TOML ?? join(root, "wrangler.toml");
const wranglerBin =
  process.env.WRANGLER_BIN ??
  (existsSync(join(root, "node_modules/.bin/wrangler"))
    ? join(root, "node_modules/.bin/wrangler")
    : "npx");
const wranglerPrefix = wranglerBin === "npx" ? ["wrangler"] : [];

/* label -> SQL count. song_lyrics counts only rows with actual
 * text (empty-text rows are deletion tombstones). */
const COUNTS = {
  lyrics: "SELECT COUNT(*) AS n FROM song_lyrics WHERE trim(lyrics_text) <> ''",
  profiles: "SELECT COUNT(*) AS n FROM profiles",
  learnerState: "SELECT COUNT(*) AS n FROM learner_state",
  catalogLessons: "SELECT COUNT(*) AS n FROM catalog_lessons",
};
const TABLES = {
  lyrics: "song_lyrics",
  profiles: "profiles",
  learnerState: "learner_state",
  catalogLessons: "catalog_lessons",
};

function fail(message, output) {
  console.error(`\n✗ ${message}`);
  if (output?.trim()) console.error(output.trim());
  process.exit(1);
}

function query(sql) {
  const res = spawnSync(
    wranglerBin,
    [
      ...wranglerPrefix,
      "d1",
      "execute",
      "DB",
      "--remote",
      "--json",
      "--command",
      sql,
    ],
    { cwd: dirname(tomlPath), encoding: "utf8", env: process.env },
  );
  if (res.status !== 0) {
    fail(
      "Comptage D1 impossible (wrangler d1 execute a échoué).",
      `${res.stdout ?? ""}\n${res.stderr ?? ""}`,
    );
  }
  const jsonText = (res.stdout ?? "").match(/\[[\s\S]*\]/)?.[0];
  let parsed;
  try {
    parsed = JSON.parse(jsonText ?? "");
  } catch {
    parsed = null;
  }
  const rows = Array.isArray(parsed) ? parsed[0]?.results : null;
  if (!Array.isArray(rows)) {
    fail("Réponse de comptage D1 illisible.", res.stdout ?? "");
  }
  return rows;
}

function currentCounts() {
  const existing = new Set(
    query(
      "SELECT name FROM sqlite_master WHERE type = 'table'",
    ).map((r) => r.name),
  );
  const counts = {};
  for (const [label, sql] of Object.entries(COUNTS)) {
    counts[label] = existing.has(TABLES[label])
      ? Number(query(sql)[0]?.n ?? 0)
      : 0;
  }
  return counts;
}

const [mode, file] = process.argv.slice(2);
if ((mode !== "snapshot" && mode !== "verify") || !file) {
  fail("Usage : d1-counts.mjs snapshot|verify <fichier.json>");
}

if (mode === "snapshot") {
  const counts = currentCounts();
  writeFileSync(file, JSON.stringify(counts));
  console.log(
    `✓ Données D1 avant déploiement : ${JSON.stringify(counts)} ` +
      "(paroles avec texte, comptes, progressions, leçons catalogue).",
  );
} else {
  let before;
  try {
    before = JSON.parse(readFileSync(file, "utf8"));
  } catch {
    fail(`Snapshot de comptage introuvable ou illisible : ${file}`);
  }
  const after = currentCounts();
  const lost = Object.keys(COUNTS).filter(
    (label) => Number(after[label] ?? 0) < Number(before[label] ?? 0),
  );
  console.log(
    `Données D1 avant : ${JSON.stringify(before)} · après : ${JSON.stringify(after)}.`,
  );
  if (lost.length) {
    fail(
      `PERTE DE DONNÉES pendant le déploiement (${lost.join(", ")}) : ` +
        "le Worker déployé ne pointe peut-être plus sur la bonne base D1, " +
        "ou une migration a supprimé des lignes. Ne restaure rien avant " +
        "d'avoir vérifié quelle base contient tes données " +
        "(Cloudflare → D1 → my-cantonese-materials).",
    );
  }
  console.log("✓ Aucune donnée perdue pendant le déploiement.");
}
