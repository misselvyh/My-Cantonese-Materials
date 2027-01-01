#!/usr/bin/env node
/* One-command Cloudflare setup for My Cantonese Materials:
 *   npm install && npm run setup
 * Steps: verify Wrangler login -> create the D1 database (or reuse
 * the existing one) -> write its id into wrangler.toml -> apply
 * migrations to the remote D1 -> build the client -> deploy.
 * Safe to re-run: an existing database_id in wrangler.toml is kept,
 * migrations are idempotent, deploy just publishes a new version.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const wranglerBin = existsSync(join(root, "node_modules/.bin/wrangler"))
  ? join(root, "node_modules/.bin/wrangler")
  : "npx";
const wranglerArgs = wranglerBin === "npx" ? ["wrangler"] : [];

function run(args, { capture = false } = {}) {
  const result = spawnSync(wranglerBin, [...wranglerArgs, ...args], {
    cwd: root,
    encoding: "utf8",
    stdio: capture ? "pipe" : "inherit",
  });
  if (capture) return result;
  if (result.status !== 0) {
    console.error(`\n✗ Command failed: wrangler ${args.join(" ")}`);
    process.exit(result.status ?? 1);
  }
  return result;
}

function step(message) {
  console.log(`\n▸ ${message}`);
}

const tomlPath = join(root, "wrangler.toml");
let toml = readFileSync(tomlPath, "utf8");
const dbName = toml.match(/database_name\s*=\s*"([^"]+)"/)?.[1] ??
  "my-cantonese-materials";
const currentId = toml.match(/database_id\s*=\s*"([^"]+)"/)?.[1] ?? "";

step("Checking Cloudflare login (wrangler whoami)…");
const whoami = run(["whoami"], { capture: true });
if (whoami.status !== 0) {
  console.log("Not logged in. Opening the Cloudflare login flow…");
  run(["login"]);
}

if (currentId && currentId !== "REPLACE_WITH_D1_DATABASE_ID") {
  step(`D1 database already configured (${dbName}, ${currentId}).`);
} else {
  step(`Creating D1 database “${dbName}” (reused if it already exists)…`);
  let databaseId = "";
  const created = run(["d1", "create", dbName], { capture: true });
  const createOut = `${created.stdout ?? ""}\n${created.stderr ?? ""}`;
  databaseId = createOut.match(/database_id\s*=\s*"([0-9a-f-]{36})"/)?.[1] ?? "";
  if (!databaseId) {
    const listed = run(["d1", "list", "--json"], { capture: true });
    try {
      const databases = JSON.parse(listed.stdout);
      databaseId =
        databases.find((d) => d.name === dbName)?.uuid ??
        databases.find((d) => d.name === dbName)?.database_id ??
        "";
    } catch {
      // Fall through to the error below.
    }
  }
  if (!databaseId) {
    console.error(
      "\n✗ Could not create or find the D1 database. Output was:\n" +
        createOut +
        "\nCreate it manually (npx wrangler d1 create " +
        dbName +
        "), paste the database_id into wrangler.toml, then re-run npm run setup.",
    );
    process.exit(1);
  }
  toml = toml.replace(
    /database_id\s*=\s*"[^"]*"/,
    `database_id = "${databaseId}"`,
  );
  writeFileSync(tomlPath, toml);
  console.log(`✓ wrangler.toml updated with database_id ${databaseId}`);
  console.log(
    "  Commit this change so GitHub deployments use the same database.",
  );
}

step("Applying D1 migrations (remote)…");
run(["d1", "migrations", "apply", "DB", "--remote"]);

step("Building the client (vite build)…");
execFileSync("npm", ["run", "build"], { cwd: root, stdio: "inherit" });

step("Deploying the Worker…");
run(["deploy"]);

console.log(`
✓ Done. Your app is live at the workers.dev URL printed above.

First sign-in (Profile tab):
  username: admin
  password: admin  (default — you will be forced to change it)
  setup code: the one-time code issued to you in Muse
              (required while the default password is active)

Optional AI refinement (translations / Cantonese tool / admin parsing):
  npx wrangler secret put AI_API_KEY
Without it, offline tools and bundled translations keep working.
See README-DEPLOY.md for custom domain, GitHub auto-deploy, R2 audio
storage and migrating your Muse data (Admin → Export/Import backup).
`);
