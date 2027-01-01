#!/usr/bin/env node
/* Ensure the D1 database exists and wrangler.toml points at it.
 *
 * Used by the GitHub Actions workflow (.github/workflows/deploy.yml)
 * so deployment works 100% from GitHub, with only the two Actions
 * secrets CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID (Wrangler
 * reads them from the environment) — no local `npm run setup`, no
 * database_id to commit by hand. The toml patch happens in the CI
 * runner only; every run re-resolves the same database by name, so
 * re-runs are idempotent and never create duplicates.
 *
 * Also runnable locally: `node cloudflare/scripts/ensure-d1.mjs`
 * after `npx wrangler login`.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// Repo root: this script lives in cloudflare/scripts/. In the export
// zip that is also its location; WRANGLER_TOML overrides for tests.
const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const tomlPath = process.env.WRANGLER_TOML ?? join(root, "wrangler.toml");
const wranglerBin =
  process.env.WRANGLER_BIN ??
  (existsSync(join(root, "node_modules/.bin/wrangler"))
    ? join(root, "node_modules/.bin/wrangler")
    : "npx");
const wranglerPrefix = wranglerBin === "npx" ? ["wrangler"] : [];

function wrangler(args) {
  return spawnSync(wranglerBin, [...wranglerPrefix, ...args], {
    cwd: dirname(tomlPath),
    encoding: "utf8",
    env: process.env,
  });
}

function fail(message, output) {
  console.error(`\n✗ ${message}`);
  if (output?.trim()) console.error(output.trim());
  console.error(
    "\nVérifie les secrets GitHub CLOUDFLARE_API_TOKEN et " +
      "CLOUDFLARE_ACCOUNT_ID (Settings → Secrets and variables → " +
      "Actions), et que le token Cloudflare a les permissions " +
      "« Edit Cloudflare Workers » + Account → D1 → Edit.",
  );
  process.exit(1);
}

let toml = readFileSync(tomlPath, "utf8");
const dbName =
  toml.match(/database_name\s*=\s*"([^"]+)"/)?.[1] ??
  "my-cantonese-materials";
const currentId = toml.match(/database_id\s*=\s*"([^"]+)"/)?.[1] ?? "";

if (currentId && currentId !== "REPLACE_WITH_D1_DATABASE_ID") {
  console.log(`✓ Base D1 déjà configurée (${dbName}, ${currentId}).`);
  process.exit(0);
}

// 1. Reuse the database if it already exists on the account.
let databaseId = "";
const listed = wrangler(["d1", "list", "--json"]);
if (listed.status === 0) {
  // Wrangler may print warnings before the JSON array: take the array.
  const jsonText = (listed.stdout ?? "").match(/\[[\s\S]*\]/)?.[0];
  try {
    const databases = JSON.parse(jsonText ?? "[]");
    const found = databases.find((d) => d.name === dbName);
    databaseId = found?.uuid ?? found?.database_id ?? "";
  } catch {
    // Fall through to creation; its error will be clearer.
  }
} else {
  fail(
    "Impossible de lister les bases D1 (token ou Account ID invalide ?).",
    `${listed.stdout ?? ""}\n${listed.stderr ?? ""}`,
  );
}

// 2. Create it on first deployment.
if (!databaseId) {
  console.log(`▸ Création de la base D1 « ${dbName} »…`);
  const created = wrangler(["d1", "create", dbName]);
  const createOut = `${created.stdout ?? ""}\n${created.stderr ?? ""}`;
  databaseId =
    createOut.match(/database_id\s*=\s*"([0-9a-f-]{36})"/i)?.[1] ??
    createOut.match(/\b([0-9a-f]{8}-[0-9a-f-]{27})\b/i)?.[1] ??
    "";
  if (!databaseId) {
    // Lost a race with a parallel run: list again before giving up.
    const relisted = wrangler(["d1", "list", "--json"]);
    const jsonText = (relisted.stdout ?? "").match(/\[[\s\S]*\]/)?.[0];
    try {
      const databases = JSON.parse(jsonText ?? "[]");
      const found = databases.find((d) => d.name === dbName);
      databaseId = found?.uuid ?? found?.database_id ?? "";
    } catch {
      // Reported below with the create output.
    }
  }
  if (!databaseId) {
    fail(`Impossible de créer la base D1 « ${dbName} ».`, createOut);
  }
}

// 3. Point wrangler.toml at it (runner copy only; not committed).
toml = toml.replace(
  /database_id\s*=\s*"[^"]*"/,
  `database_id = "${databaseId}"`,
);
writeFileSync(tomlPath, toml);
console.log(`✓ Base D1 prête (${dbName}, ${databaseId}).`);
