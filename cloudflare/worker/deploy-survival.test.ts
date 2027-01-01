/* Deploy-survival guard (Lam, 2027-01-02: "Avant push, un restore
 * de lyrics avait été fait, mais après push effacé" + sign-in
 * failing with a cross-request promise error on the deployed
 * Cloudflare copy).
 *
 * What this pins:
 *  1. A full redeploy cycle — D1 migrations already recorded by
 *     Wrangler (so only the idempotent CREATE IF NOT EXISTS ones
 *     could ever re-run), then the Worker's startup schema repair,
 *     twice and concurrently — never deletes or alters restored
 *     lyrics, field by field.
 *  2. No destructive SQL (DROP / DELETE / TRUNCATE) exists in the
 *     Cloudflare migrations, the schema repair, or the deploy
 *     workflow/scripts.
 *  3. The Worker never caches a promise at module level (the
 *     handle_cross_request_promise_resolution failure): two
 *     successive requests, sign-in included, both settle.
 * Run: bun test cloudflare/worker/deploy-survival.test.ts */
import { Database } from "bun:sqlite";
import { describe, expect, test } from "bun:test";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Actions } from "../../server/src/actions";
import { ensureSchema, type D1Like } from "./schema";
import worker from "./index";

const root = join(import.meta.dir, "..", "..");
const TOKEN = "test-admin-session-token";
const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** D1-shaped adapter over bun:sqlite, batch included. */
function fakeD1(db: Database): D1Like & Record<string, unknown> {
  const prepare = (sql: string) => {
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
        return { results: db.query(sql).all(...(values as never[])) as T[] };
      },
      async raw<T>() {
        return db
          .query(sql)
          .all(...(values as never[]))
          .map((row) => Object.values(row as Record<string, unknown>)) as T[];
      },
      async run() {
        db.query(sql).run(...(values as never[]));
        return { success: true, meta: {} };
      },
    };
    return stmt;
  };
  return {
    prepare,
    async batch(statements: ReturnType<typeof prepare>[]) {
      const out = [];
      for (const statement of statements) {
        try {
          out.push(await statement.all());
        } catch {
          out.push(await statement.run());
        }
      }
      return out;
    },
  } as never;
}

function deployedDb() {
  const sqlite = new Database(":memory:");
  const migrations = readdirSync(join(root, "cloudflare/migrations"))
    .filter((f) => f.endsWith(".sql"))
    .sort();
  for (const file of migrations) {
    sqlite.exec(
      readFileSync(join(root, "cloudflare/migrations", file), "utf8"),
    );
  }
  const now = Date.now();
  sqlite
    .prepare(
      `INSERT INTO admin_account
       (id, username, password_hash, is_default, email,
        session_token_hash, session_expires_at, failed_attempts,
        created_at, updated_at)
       VALUES (1, 'admin', 'pbkdf2$test', 0, '', ?, ?, 0, ?, ?)`,
    )
    .run(sha256(TOKEN), now + 3600_000, now, now);
  return sqlite;
}

const BACKUP = {
  format: "my-cantonese-materials-backup",
  version: 1,
  content: {
    lyrics: [
      {
        videoId: "restored001",
        title: "隨時隨地",
        artist: "測試",
        text: "隨時隨地\n陪住你",
        annotations: {
          fr: {
            lines: [
              {
                chars: "隨時隨地",
                jyut: "ceoi⁴ si⁴ ceoi⁴ dei⁶",
                translation: "À tout moment, partout",
                note: "note du professeur",
                noteRegion: "hk",
                path: "MANUAL",
                edited: true,
              },
            ],
            vocab: [
              { chars: "隨時", jyut: "ceoi⁴ si⁴", meaning: "à tout moment" },
            ],
          },
        },
        createdAt: "2027-01-01T20:00:00.000Z",
        updatedAt: "2027-01-01T21:00:00.000Z",
      },
      {
        videoId: "restored002",
        title: "8號走廊",
        artist: "測試",
        text: "八號走廊入面",
        annotations: {},
      },
    ],
    deletedLyrics: ["deleted0001"],
  },
};

function lyricsRows(sqlite: Database) {
  return sqlite
    .prepare(
      `SELECT video_id, title, artist, lyrics_text, annotation_json,
              created_at, updated_at
       FROM song_lyrics ORDER BY video_id`,
    )
    .all();
}

describe("lyrics survive a redeploy", () => {
  test("restore → simulated redeploy (migrations + Worker startup) → identical rows", async () => {
    const sqlite = deployedDb();
    const db = drizzle(sqlite);
    const ctx = {
      viewer: null,
      db: () => db,
      blobs: { put: async () => {}, getUrl: async (k: string) => k },
      inference: {
        complete: async () => {
          throw new Error("no inference in tests");
        },
      },
    } as never;

    const imported = await (
      Actions.adminImportBackup as never as {
        handler: (
          c: never,
          a: unknown,
        ) => Promise<{ counts: { lyrics: number }; warnings: string[] }>;
      }
    ).handler(ctx, {
      authToken: TOKEN,
      mode: "merge",
      sections: {
        lessons: false,
        vocabulary: false,
        playlist: false,
        lyrics: true,
        extra: false,
        users: false,
      },
      backup: BACKUP,
    });
    expect(imported.counts.lyrics).toBe(2);
    const before = lyricsRows(sqlite);
    expect(before).toHaveLength(3); // 2 restored + 1 tombstone

    /* Simulated redeploy, exactly as the workflow + Worker do it:
     * Wrangler applies only migrations not yet recorded (none on a
     * redeploy; the CREATE IF NOT EXISTS ones are re-run here to
     * prove even that is harmless), then the first requests run
     * the schema self-repair — twice, concurrently, as two cold
     * requests would. */
    for (const file of [
      "0001_init.sql",
      "0002_repair_accounts_schema.sql",
      "0003_friendships.sql",
    ]) {
      sqlite.exec(
        readFileSync(join(root, "cloudflare/migrations", file), "utf8"),
      );
    }
    await Promise.all([
      ensureSchema(fakeD1(sqlite)),
      ensureSchema(fakeD1(sqlite)),
    ]);
    await ensureSchema(fakeD1(sqlite));

    expect(lyricsRows(sqlite)).toEqual(before);
  });

  test("no destructive SQL in migrations, schema repair, workflow or deploy scripts", () => {
    const files = [
      ...readdirSync(join(root, "cloudflare/migrations"))
        .filter((f) => f.endsWith(".sql"))
        .map((f) => join(root, "cloudflare/migrations", f)),
      join(root, "cloudflare/worker/schema.ts"),
      join(root, "cloudflare/.github/workflows/deploy.yml"),
      join(root, "cloudflare/scripts/ensure-d1.mjs"),
      join(root, "cloudflare/scripts/d1-counts.mjs"),
      join(root, "cloudflare/scripts/setup.mjs"),
    ];
    for (const file of files) {
      const text = readFileSync(file, "utf8");
      expect(text, file).not.toMatch(
        /\b(DROP\s+TABLE|DELETE\s+FROM|TRUNCATE|d1\s+delete)\b/i,
      );
    }
  });

  test("worker source caches no module-level promise", () => {
    const source = readFileSync(
      join(root, "cloudflare/worker/index.ts"),
      "utf8",
    ).replace(/\/\*[\s\S]*?\*\//g, "");
    expect(source).not.toMatch(/let\s+\w+\s*:\s*Promise/);
    expect(source).not.toMatch(/\?\?=\s*ensureSchema/);
    expect(source).toContain("let schemaRepaired = false");
  });
});

describe("worker successive requests (cross-request promise regression)", () => {
  test("sign-in attempt, lyrics ids and admin list all settle, in sequence and concurrently", async () => {
    const sqlite = deployedDb();
    const now = Date.now();
    sqlite
      .prepare(
        `INSERT INTO song_lyrics
         (video_id, title, artist, lyrics_text, annotation_json,
          created_at, updated_at)
         VALUES ('restored001', '隨時隨地', '測試', '隨時隨地', '{}', ?, ?)`,
      )
      .run(now, now);
    const env = {
      DB: fakeD1(sqlite),
      ASSETS: {
        fetch: async () => new Response("asset", { status: 200 }),
      },
    } as never;

    const call = (action: string, args: unknown) =>
      worker.fetch(
        new Request("https://example.test/api/actions", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ action, args }),
        }),
        env,
      );
    const settle = async (promise: Promise<Response>) => {
      const res = await Promise.race([
        promise,
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error("request never settled")), 5000),
        ),
      ]);
      return { status: res.status, body: await res.json() };
    };

    /* First request of the isolate runs the schema repair; the
     * next ones must not inherit its promise. Sign-in with wrong
     * credentials still exercises the full DB path and must answer
     * (an error response), never hang. */
    const signIn = await settle(
      call("signIn", { username: "admin", password: "wrong", setupCode: "" }),
    );
    expect([200, 400]).toContain(signIn.status);

    const ids = await settle(call("getLyricsVideoIds", {}));
    expect(ids.status).toBe(200);
    expect(
      (ids.body as { result: { videoIds: string[] } }).result.videoIds,
    ).toEqual(["restored001"]);

    const [adminList, song] = await Promise.all([
      settle(call("adminListSongLyrics", { authToken: TOKEN })),
      settle(
        call("getSongLyrics", { videoId: "restored001", lang: "fr" }),
      ),
    ]);
    expect(adminList.status).toBe(200);
    expect(
      (adminList.body as { result: { entries: unknown[] } }).result.entries,
    ).toHaveLength(1);
    expect(song.status).toBe(200);
    expect(
      (song.body as { result: { exists: boolean } }).result.exists,
    ).toBe(true);
  });
});
