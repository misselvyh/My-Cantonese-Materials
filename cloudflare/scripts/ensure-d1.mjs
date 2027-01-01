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

/* List the account's D1 databases, or fail. DATA-SAFETY RULE
 * (2027-01-02, lyrics "erased" after a push): a database is only
 * ever CREATED when this list was read successfully AND contains
 * no database with our name. Any doubt — unreadable output, a
 * same-named database whose id cannot be read, several databases
 * sharing the name — stops the deployment instead of guessing:
 * creating a fresh empty database and binding the Worker to it
 * would make every account, progress and restored lyric vanish
 * from the app even though the real database still exists. */
function listDatabases() {
  const listed = wrangler(["d1", "list", "--json"]);
  if (listed.status !== 0) {
    fail(
      "Impossible de lister les bases D1 (token ou Account ID invalide ?).",
      `${listed.stdout ?? ""}\n${listed.stderr ?? ""}`,
    );
  }
  // Wrangler may print warnings before the JSON array: take the array.
  const jsonText = (listed.stdout ?? "").match(/\[[\s\S]*\]/)?.[0];
  let databases;
  try {
    databases = JSON.parse(jsonText ?? "");
  } catch {
    databases = null;
  }
  if (!Array.isArray(databases)) {
    fail(
      "Liste des bases D1 illisible : déploiement arrêté sans rien créer, " +
        "pour ne pas risquer de brancher l'app sur une base vide.",
      listed.stdout ?? "",
    );
  }
  return databases;
}

function resolveExistingId(databases) {
  const matches = databases.filter((d) => d && d.name === dbName);
  if (matches.length > 1) {
    fail(
      `Plusieurs bases D1 portent le nom « ${dbName} » ` +
        `(${matches.map((d) => d.uuid ?? d.database_id ?? "?").join(", ")}) : ` +
        "déploiement arrêté. Écris le bon database_id dans wrangler.toml " +
        "(celui de la base qui contient tes données) puis repousse.",
    );
  }
  const found = matches[0];
  if (!found) return "";
  const id = found.uuid ?? found.database_id ?? "";
  if (!id) {
    fail(
      `La base D1 « ${dbName} » existe mais son identifiant est illisible : ` +
        "déploiement arrêté sans rien créer, pour ne pas brancher l'app " +
        "sur une base vide.",
      JSON.stringify(found),
    );
  }
  return id;
}

// 1. Reuse the database if it already exists on the account.
let databaseId = resolveExistingId(listDatabases());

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
    // Lost a race with a parallel run: list again before giving up
    // (same strict rules: ambiguity stops the deployment).
    databaseId = resolveExistingId(listDatabases());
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
