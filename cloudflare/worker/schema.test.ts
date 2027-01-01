/* D1 schema self-repair guard (Lam, 2027-01-01): the super-admin
 * sign-in on her deployed Cloudflare copy failed with
 *   Failed query: select ... from "admin_account" ...
 * because her existing D1 database predated the user-account
 * tables and Wrangler never re-runs an edited 0001 migration.
 * These tests pin the repair: migration 0002 + the Worker's
 * runtime ensureSchema() upgrade an existing database in place
 * (missing tables created, missing columns added, rows kept) and
 * are no-ops on a fresh/current one.
 * Run: bun test cloudflare/worker/schema.test.ts */
import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { ensureSchema, type D1Like } from "./schema";

const root = join(import.meta.dir, "..", "..");
const migration0002 = readFileSync(
  join(root, "cloudflare/migrations/0002_repair_accounts_schema.sql"),
  "utf8",
);

/** Minimal D1-shaped adapter over bun:sqlite. */
function fakeD1(db: Database): D1Like {
  return {
    prepare(sql: string) {
      let values: unknown[] = [];
      const stmt = {
        bind(...v: unknown[]) {
          values = v;
          return stmt;
        },
        async first<T>() {
          return (db.query(sql).get(...(values as never[])) ?? null) as T | null;
        },
        async all<T>() {
          return {
            results: db.query(sql).all(...(values as never[])) as T[],
          };
        },
        async run() {
          db.query(sql).run(...(values as never[]));
          return {};
        },
      };
      return stmt;
    },
  };
}

const ADMIN_SELECT =
  'select "id", "username", "password_hash", "is_default", "email", ' +
  '"session_token_hash", "session_expires_at", "failed_attempts", ' +
  '"locked_until", "created_at", "updated_at", "last_login_at" ' +
  'from "admin_account" where "admin_account"."id" = ? limit ?';

function tableNames(db: Database): string[] {
  return (
    db
      .query("SELECT name FROM sqlite_master WHERE type='table'")
      .all() as { name: string }[]
  ).map((r) => r.name);
}

describe("Cloudflare D1 schema repair", () => {
  test("existing database without account tables is repaired, rows kept", async () => {
    const db = new Database(":memory:");
    // Lam's deployed state: pre-accounts schema, with data.
    db.exec(
      `CREATE TABLE learner_state (
         viewer_key TEXT PRIMARY KEY, lang TEXT NOT NULL DEFAULT 'en',
         xp INTEGER NOT NULL DEFAULT 0, progress_json TEXT NOT NULL DEFAULT '{}',
         lesson_prefs_json TEXT NOT NULL DEFAULT '{}',
         game_results_json TEXT NOT NULL DEFAULT '{}',
         srs_json TEXT NOT NULL DEFAULT '{}',
         learning_json TEXT NOT NULL DEFAULT '{}',
         updated_at INTEGER NOT NULL);
       INSERT INTO learner_state (viewer_key, xp, updated_at)
         VALUES ('profile:keep-me', 42, 123);`,
    );
    expect(() => db.query(ADMIN_SELECT).get(1, 1)).toThrow();

    await ensureSchema(fakeD1(db));

    // The exact failing query now works (no admin row yet).
    expect(db.query(ADMIN_SELECT).get(1, 1)).toBeNull();
    for (const table of [
      "profiles",
      "admin_account",
      "password_reset_requests",
      "auth_challenges",
      "contact_messages",
      "duels",
      "friendships",
      "blob_store",
    ]) {
      expect(tableNames(db)).toContain(table);
    }
    // Existing data untouched.
    const kept = db
      .query("SELECT xp FROM learner_state WHERE viewer_key='profile:keep-me'")
      .get() as { xp: number };
    expect(kept.xp).toBe(42);
    // Idempotent: a second pass changes nothing and does not throw.
    await ensureSchema(fakeD1(db));
    expect(db.query(ADMIN_SELECT).get(1, 1)).toBeNull();
  });

  test("partial admin_account gains its missing columns, row kept", async () => {
    const db = new Database(":memory:");
    db.exec(
      `CREATE TABLE admin_account (
         id INTEGER PRIMARY KEY, username TEXT NOT NULL DEFAULT 'admin',
         password_hash TEXT NOT NULL);
       INSERT INTO admin_account (id, username, password_hash)
         VALUES (1, 'admin', 'existing-hash');`,
    );
    await ensureSchema(fakeD1(db));
    const row = db.query(ADMIN_SELECT).get(1, 1) as {
      password_hash: string;
      is_default: number;
      email: string;
    };
    expect(row.password_hash).toBe("existing-hash");
    expect(row.is_default).toBe(1);
    expect(row.email).toBe("");
  });

  test("migration 0002 repairs an old database and no-ops on a fresh one", () => {
    const old = new Database(":memory:");
    old.exec(
      "CREATE TABLE learner_state (viewer_key TEXT PRIMARY KEY, updated_at INTEGER NOT NULL)",
    );
    old.exec(migration0002);
    expect(tableNames(old)).toContain("admin_account");
    expect(old.query(ADMIN_SELECT).get(1, 1)).toBeNull();
    // Re-applying (fresh DB: 0001 then 0002) must not throw.
    old.exec(migration0002);

    const fresh = new Database(":memory:");
    fresh.exec(
      readFileSync(
        join(root, "cloudflare/migrations/0001_init.sql"),
        "utf8",
      ),
    );
    fresh.exec(migration0002);
    expect(fresh.query(ADMIN_SELECT).get(1, 1)).toBeNull();
  });
});
