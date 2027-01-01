/* Deploy guard tests (Lam, 2027-01-02): ensure-d1 must never
 * create/bind a fresh empty database when the existing one cannot
 * be identified with certainty, and d1-counts must fail a deploy
 * that loses rows. Both scripts run against a fake wrangler.
 * Run: bun test cloudflare/scripts/deploy-guards.test.ts */
import { describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const scripts = import.meta.dir;

const FAKE_WRANGLER = `#!/usr/bin/env node
const fs = require("node:fs");
const args = process.argv.slice(2);
if (process.env.FAKE_CALLS) fs.appendFileSync(process.env.FAKE_CALLS, args.join(" ") + "\\n");
if (args[0] === "d1" && args[1] === "list") {
  process.stdout.write(process.env.FAKE_LIST ?? "[]");
  process.exit(Number(process.env.FAKE_LIST_STATUS ?? 0));
}
if (args[0] === "d1" && args[1] === "create") {
  console.log('database_id = "99999999-8888-7777-6666-555555555555"');
  process.exit(0);
}
if (args[0] === "d1" && args[1] === "execute") {
  const sql = args[args.indexOf("--command") + 1] ?? "";
  const counts = JSON.parse(process.env.FAKE_COUNTS ?? "{}");
  let rows;
  if (sql.includes("sqlite_master")) {
    rows = Object.keys(counts).map((name) => ({ name }));
  } else {
    const table = Object.keys(counts).find((t) => sql.includes("FROM " + t));
    rows = [{ n: table ? counts[table] : 0 }];
  }
  console.log(JSON.stringify([{ results: rows, success: true }]));
  process.exit(0);
}
process.exit(1);
`;

function setup() {
  const dir = mkdtempSync(join(tmpdir(), "mcm-deploy-guards-"));
  const wrangler = join(dir, "wrangler");
  writeFileSync(wrangler, FAKE_WRANGLER);
  chmodSync(wrangler, 0o755);
  const toml = join(dir, "wrangler.toml");
  writeFileSync(
    toml,
    'name = "my-cantonese-materials"\n' +
      "[[d1_databases]]\n" +
      'binding = "DB"\n' +
      'database_name = "my-cantonese-materials"\n' +
      'database_id = "REPLACE_WITH_D1_DATABASE_ID"\n',
  );
  const calls = join(dir, "calls.log");
  const run = (script: string, env: Record<string, string>, extra: string[] = []) =>
    spawnSync("node", [join(scripts, script), ...extra], {
      encoding: "utf8",
      env: {
        ...process.env,
        WRANGLER_BIN: wrangler,
        WRANGLER_TOML: toml,
        FAKE_CALLS: calls,
        ...env,
      },
    });
  return { dir, toml, calls, run };
}

const EXISTING =
  '[{"uuid":"11111111-2222-3333-4444-555555555555","name":"my-cantonese-materials"}]';

describe("ensure-d1 data safety", () => {
  test("existing database is reused, nothing created", () => {
    const { toml, calls, run } = setup();
    const res = run("ensure-d1.mjs", { FAKE_LIST: EXISTING });
    expect(res.status).toBe(0);
    expect(readFileSync(toml, "utf8")).toContain(
      "11111111-2222-3333-4444-555555555555",
    );
    expect(readFileSync(calls, "utf8")).not.toContain("d1 create");
  });

  test("unreadable list stops the deploy, creates nothing", () => {
    const { calls, run } = setup();
    const res = run("ensure-d1.mjs", { FAKE_LIST: "not json at all" });
    expect(res.status).not.toBe(0);
    expect(readFileSync(calls, "utf8")).not.toContain("d1 create");
  });

  test("duplicate names stop the deploy, create nothing", () => {
    const { calls, run } = setup();
    const res = run("ensure-d1.mjs", {
      FAKE_LIST:
        '[{"uuid":"11111111-2222-3333-4444-555555555555","name":"my-cantonese-materials"},' +
        '{"uuid":"aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee","name":"my-cantonese-materials"}]',
    });
    expect(res.status).not.toBe(0);
    expect(res.stdout + res.stderr).toContain("Plusieurs bases D1");
    expect(readFileSync(calls, "utf8")).not.toContain("d1 create");
  });

  test("same-named database without readable id stops the deploy", () => {
    const { calls, run } = setup();
    const res = run("ensure-d1.mjs", {
      FAKE_LIST: '[{"name":"my-cantonese-materials"}]',
    });
    expect(res.status).not.toBe(0);
    expect(readFileSync(calls, "utf8")).not.toContain("d1 create");
  });

  test("first deploy (empty list) still creates the database", () => {
    const { toml, run } = setup();
    const res = run("ensure-d1.mjs", { FAKE_LIST: "[]" });
    expect(res.status).toBe(0);
    expect(readFileSync(toml, "utf8")).toContain(
      "99999999-8888-7777-6666-555555555555",
    );
  });
});

describe("d1-counts deploy guard", () => {
  const counts = (lyrics: number) =>
    JSON.stringify({
      song_lyrics: lyrics,
      profiles: 3,
      learner_state: 4,
      catalog_lessons: 0,
    });

  test("snapshot then verify passes when counts hold or grow", () => {
    const { dir, run } = setup();
    const file = join(dir, "before.json");
    expect(
      run("d1-counts.mjs", { FAKE_COUNTS: counts(9) }, ["snapshot", file])
        .status,
    ).toBe(0);
    expect(existsSync(file)).toBe(true);
    expect(
      run("d1-counts.mjs", { FAKE_COUNTS: counts(9) }, ["verify", file])
        .status,
    ).toBe(0);
    expect(
      run("d1-counts.mjs", { FAKE_COUNTS: counts(10) }, ["verify", file])
        .status,
    ).toBe(0);
  });

  test("verify fails the deploy when lyrics disappeared", () => {
    const { dir, run } = setup();
    const file = join(dir, "before.json");
    run("d1-counts.mjs", { FAKE_COUNTS: counts(9) }, ["snapshot", file]);
    const res = run("d1-counts.mjs", { FAKE_COUNTS: counts(0) }, [
      "verify",
      file,
    ]);
    expect(res.status).not.toBe(0);
    expect(res.stdout + res.stderr).toContain("PERTE DE DONNÉES");
  });
});
