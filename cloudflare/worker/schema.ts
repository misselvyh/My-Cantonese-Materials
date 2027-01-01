/* D1 schema self-repair — My Cantonese Materials (Cloudflare).
 *
 * Why this exists (2027-01-01): Lam's deployed D1 database was
 * created by an earlier export whose `0001_init.sql` predated the
 * user-account tables. Wrangler records applied migrations by name
 * and never re-runs an edited `0001`, so the newer code queried
 * `admin_account` on a database that did not have it and the
 * super-admin sign-in failed with a raw "Failed query" error.
 *
 * Two layers now make that impossible to repeat:
 *   1. `cloudflare/migrations/0002_repair_accounts_schema.sql`
 *      (CREATE TABLE IF NOT EXISTS for the full current schema),
 *      applied automatically by the GitHub Actions workflow on the
 *      next push, on the existing database as well as a fresh one.
 *   2. This runtime check, run once per Worker isolate before the
 *      first action/blob request: it creates any missing table and
 *      adds any missing column (PRAGMA table_info + ALTER TABLE),
 *      so even a database whose migrations were skipped, partially
 *      applied, or created by hand is upgraded in place. Existing
 *      rows are never touched or deleted.
 *
 * Keep the table/column definitions in sync with
 * `cloudflare/migrations/0001_init.sql` and `server/src/schema.ts`.
 */

export interface D1PreparedLike {
  bind(...values: unknown[]): D1PreparedLike;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface D1Like {
  prepare(sql: string): D1PreparedLike;
  /** D1 batch: many statements in one round trip. Optional so
   * test doubles can stay minimal; ensureSchema falls back to
   * sequential runs without it. */
  batch?(
    statements: D1PreparedLike[],
  ): Promise<{ results?: Record<string, unknown>[] }[]>;
}

interface TableDef {
  create: string;
  /** Column name -> definition used by ALTER TABLE ADD COLUMN when
   * the column is missing on an existing table. NOT NULL columns
   * carry a default so the ALTER succeeds on tables with rows;
   * PRIMARY KEY is omitted (SQLite cannot add one afterwards). */
  columns: Record<string, string>;
}

const TABLES: Record<string, TableDef> = {
  learner_state: {
    create: `CREATE TABLE IF NOT EXISTS learner_state (
      viewer_key TEXT PRIMARY KEY,
      lang TEXT NOT NULL DEFAULT 'en',
      xp INTEGER NOT NULL DEFAULT 0,
      progress_json TEXT NOT NULL DEFAULT '{}',
      lesson_prefs_json TEXT NOT NULL DEFAULT '{}',
      game_results_json TEXT NOT NULL DEFAULT '{}',
      srs_json TEXT NOT NULL DEFAULT '{}',
      learning_json TEXT NOT NULL DEFAULT '{}',
      updated_at INTEGER NOT NULL
    )`,
    columns: {
      viewer_key: "TEXT NOT NULL DEFAULT ''",
      lang: "TEXT NOT NULL DEFAULT 'en'",
      xp: "INTEGER NOT NULL DEFAULT 0",
      progress_json: "TEXT NOT NULL DEFAULT '{}'",
      lesson_prefs_json: "TEXT NOT NULL DEFAULT '{}'",
      game_results_json: "TEXT NOT NULL DEFAULT '{}'",
      srs_json: "TEXT NOT NULL DEFAULT '{}'",
      learning_json: "TEXT NOT NULL DEFAULT '{}'",
      updated_at: "INTEGER NOT NULL DEFAULT 0",
    },
  },
  catalog_books: {
    create: `CREATE TABLE IF NOT EXISTS catalog_books (
      slot INTEGER PRIMARY KEY,
      title TEXT NOT NULL,
      meta TEXT NOT NULL DEFAULT '',
      deleted INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    )`,
    columns: {
      slot: "INTEGER NOT NULL DEFAULT 0",
      title: "TEXT NOT NULL DEFAULT ''",
      meta: "TEXT NOT NULL DEFAULT ''",
      deleted: "INTEGER NOT NULL DEFAULT 0",
      updated_at: "INTEGER NOT NULL DEFAULT 0",
    },
  },
  catalog_lessons: {
    create: `CREATE TABLE IF NOT EXISTS catalog_lessons (
      slot INTEGER PRIMARY KEY,
      book_slot INTEGER NOT NULL,
      vol INTEGER NOT NULL DEFAULT 1,
      n INTEGER NOT NULL DEFAULT 1,
      title_zh TEXT NOT NULL,
      title_en TEXT NOT NULL DEFAULT '',
      body_json TEXT NOT NULL DEFAULT '[]',
      deleted INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    )`,
    columns: {
      slot: "INTEGER NOT NULL DEFAULT 0",
      book_slot: "INTEGER NOT NULL DEFAULT 0",
      vol: "INTEGER NOT NULL DEFAULT 1",
      n: "INTEGER NOT NULL DEFAULT 1",
      title_zh: "TEXT NOT NULL DEFAULT ''",
      title_en: "TEXT NOT NULL DEFAULT ''",
      body_json: "TEXT NOT NULL DEFAULT '[]'",
      deleted: "INTEGER NOT NULL DEFAULT 0",
      updated_at: "INTEGER NOT NULL DEFAULT 0",
    },
  },
  catalog_volumes: {
    create: `CREATE TABLE IF NOT EXISTS catalog_volumes (
      book_slot INTEGER NOT NULL,
      vol INTEGER NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      deleted INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (book_slot, vol)
    )`,
    columns: {
      book_slot: "INTEGER NOT NULL DEFAULT 0",
      vol: "INTEGER NOT NULL DEFAULT 1",
      label: "TEXT NOT NULL DEFAULT ''",
      deleted: "INTEGER NOT NULL DEFAULT 0",
      updated_at: "INTEGER NOT NULL DEFAULT 0",
    },
  },
  vocab_overrides: {
    create: `CREATE TABLE IF NOT EXISTS vocab_overrides (
      orig_chars TEXT NOT NULL,
      orig_jyut TEXT NOT NULL DEFAULT '',
      chars TEXT NOT NULL,
      jyut TEXT NOT NULL DEFAULT '',
      meaning TEXT NOT NULL DEFAULT '',
      cat TEXT NOT NULL DEFAULT '',
      cefr TEXT NOT NULL DEFAULT '',
      deleted INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL,
      PRIMARY KEY (orig_chars, orig_jyut)
    )`,
    columns: {
      orig_chars: "TEXT NOT NULL DEFAULT ''",
      orig_jyut: "TEXT NOT NULL DEFAULT ''",
      chars: "TEXT NOT NULL DEFAULT ''",
      jyut: "TEXT NOT NULL DEFAULT ''",
      meaning: "TEXT NOT NULL DEFAULT ''",
      cat: "TEXT NOT NULL DEFAULT ''",
      cefr: "TEXT NOT NULL DEFAULT ''",
      deleted: "INTEGER NOT NULL DEFAULT 0",
      updated_at: "INTEGER NOT NULL DEFAULT 0",
    },
  },
  app_settings: {
    create: `CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
    columns: {
      key: "TEXT NOT NULL DEFAULT ''",
      value: "TEXT NOT NULL DEFAULT ''",
      updated_at: "INTEGER NOT NULL DEFAULT 0",
    },
  },
  tts_cache: {
    create: `CREATE TABLE IF NOT EXISTS tts_cache (
      cache_key TEXT PRIMARY KEY,
      blob_key TEXT NOT NULL,
      provider TEXT NOT NULL,
      voice TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )`,
    columns: {
      cache_key: "TEXT NOT NULL DEFAULT ''",
      blob_key: "TEXT NOT NULL DEFAULT ''",
      provider: "TEXT NOT NULL DEFAULT ''",
      voice: "TEXT NOT NULL DEFAULT ''",
      created_at: "INTEGER NOT NULL DEFAULT 0",
    },
  },
  sentence_translations: {
    create: `CREATE TABLE IF NOT EXISTS sentence_translations (
      cache_key TEXT PRIMARY KEY,
      lang TEXT NOT NULL,
      line_id TEXT NOT NULL,
      source TEXT NOT NULL,
      translated TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      created_at INTEGER NOT NULL
    )`,
    columns: {
      cache_key: "TEXT NOT NULL DEFAULT ''",
      lang: "TEXT NOT NULL DEFAULT ''",
      line_id: "TEXT NOT NULL DEFAULT ''",
      source: "TEXT NOT NULL DEFAULT ''",
      translated: "TEXT NOT NULL DEFAULT ''",
      note: "TEXT NOT NULL DEFAULT ''",
      created_at: "INTEGER NOT NULL DEFAULT 0",
    },
  },
  content_translations: {
    create: `CREATE TABLE IF NOT EXISTS content_translations (
      lang TEXT NOT NULL,
      source_hash TEXT NOT NULL,
      source TEXT NOT NULL,
      translated TEXT NOT NULL,
      PRIMARY KEY (lang, source_hash)
    )`,
    columns: {
      lang: "TEXT NOT NULL DEFAULT ''",
      source_hash: "TEXT NOT NULL DEFAULT ''",
      source: "TEXT NOT NULL DEFAULT ''",
      translated: "TEXT NOT NULL DEFAULT ''",
    },
  },
  song_lyrics: {
    create: `CREATE TABLE IF NOT EXISTS song_lyrics (
      video_id TEXT PRIMARY KEY,
      title TEXT NOT NULL DEFAULT '',
      artist TEXT NOT NULL DEFAULT '',
      lyrics_text TEXT NOT NULL,
      annotation_json TEXT NOT NULL DEFAULT '{}',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
    columns: {
      video_id: "TEXT NOT NULL DEFAULT ''",
      title: "TEXT NOT NULL DEFAULT ''",
      artist: "TEXT NOT NULL DEFAULT ''",
      lyrics_text: "TEXT NOT NULL DEFAULT ''",
      annotation_json: "TEXT NOT NULL DEFAULT '{}'",
      created_at: "INTEGER NOT NULL DEFAULT 0",
      updated_at: "INTEGER NOT NULL DEFAULT 0",
    },
  },
  profiles: {
    create: `CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      username_key TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      gender TEXT NOT NULL DEFAULT '',
      birth_date TEXT NOT NULL DEFAULT '',
      nationality TEXT NOT NULL DEFAULT '',
      email TEXT NOT NULL DEFAULT '',
      email_key TEXT NOT NULL DEFAULT '',
      avatar INTEGER NOT NULL DEFAULT -1,
      is_admin INTEGER NOT NULL DEFAULT 0,
      is_super_admin INTEGER NOT NULL DEFAULT 0,
      session_token_hash TEXT NOT NULL DEFAULT '',
      session_expires_at INTEGER,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      last_login_at INTEGER
    )`,
    columns: {
      id: "TEXT NOT NULL DEFAULT ''",
      username: "TEXT NOT NULL DEFAULT ''",
      username_key: "TEXT NOT NULL DEFAULT ''",
      password_hash: "TEXT NOT NULL DEFAULT ''",
      gender: "TEXT NOT NULL DEFAULT ''",
      birth_date: "TEXT NOT NULL DEFAULT ''",
      nationality: "TEXT NOT NULL DEFAULT ''",
      email: "TEXT NOT NULL DEFAULT ''",
      email_key: "TEXT NOT NULL DEFAULT ''",
      avatar: "INTEGER NOT NULL DEFAULT -1",
      is_admin: "INTEGER NOT NULL DEFAULT 0",
      is_super_admin: "INTEGER NOT NULL DEFAULT 0",
      session_token_hash: "TEXT NOT NULL DEFAULT ''",
      session_expires_at: "INTEGER",
      failed_attempts: "INTEGER NOT NULL DEFAULT 0",
      locked_until: "INTEGER",
      created_at: "INTEGER NOT NULL DEFAULT 0",
      updated_at: "INTEGER NOT NULL DEFAULT 0",
      last_login_at: "INTEGER",
    },
  },
  admin_account: {
    create: `CREATE TABLE IF NOT EXISTS admin_account (
      id INTEGER PRIMARY KEY,
      username TEXT NOT NULL DEFAULT 'admin',
      password_hash TEXT NOT NULL,
      is_default INTEGER NOT NULL DEFAULT 1,
      email TEXT NOT NULL DEFAULT '',
      session_token_hash TEXT NOT NULL DEFAULT '',
      session_expires_at INTEGER,
      failed_attempts INTEGER NOT NULL DEFAULT 0,
      locked_until INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      last_login_at INTEGER
    )`,
    columns: {
      id: "INTEGER NOT NULL DEFAULT 1",
      username: "TEXT NOT NULL DEFAULT 'admin'",
      password_hash: "TEXT NOT NULL DEFAULT ''",
      is_default: "INTEGER NOT NULL DEFAULT 1",
      email: "TEXT NOT NULL DEFAULT ''",
      session_token_hash: "TEXT NOT NULL DEFAULT ''",
      session_expires_at: "INTEGER",
      failed_attempts: "INTEGER NOT NULL DEFAULT 0",
      locked_until: "INTEGER",
      created_at: "INTEGER NOT NULL DEFAULT 0",
      updated_at: "INTEGER NOT NULL DEFAULT 0",
      last_login_at: "INTEGER",
    },
  },
  password_reset_requests: {
    create: `CREATE TABLE IF NOT EXISTS password_reset_requests (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL,
      username TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      code_hash TEXT NOT NULL DEFAULT '',
      code_expires_at INTEGER,
      code_attempts INTEGER NOT NULL DEFAULT 0,
      requested_at INTEGER NOT NULL,
      issued_at INTEGER,
      resolved_at INTEGER,
      email_status TEXT NOT NULL DEFAULT '',
      email_error TEXT NOT NULL DEFAULT '',
      email_sent_at INTEGER
    )`,
    columns: {
      id: "TEXT NOT NULL DEFAULT ''",
      profile_id: "TEXT NOT NULL DEFAULT ''",
      username: "TEXT NOT NULL DEFAULT ''",
      status: "TEXT NOT NULL DEFAULT 'pending'",
      code_hash: "TEXT NOT NULL DEFAULT ''",
      code_expires_at: "INTEGER",
      code_attempts: "INTEGER NOT NULL DEFAULT 0",
      requested_at: "INTEGER NOT NULL DEFAULT 0",
      issued_at: "INTEGER",
      resolved_at: "INTEGER",
      email_status: "TEXT NOT NULL DEFAULT ''",
      email_error: "TEXT NOT NULL DEFAULT ''",
      email_sent_at: "INTEGER",
    },
  },
  auth_challenges: {
    create: `CREATE TABLE IF NOT EXISTS auth_challenges (
      id TEXT PRIMARY KEY,
      answer_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    )`,
    columns: {
      id: "TEXT NOT NULL DEFAULT ''",
      answer_hash: "TEXT NOT NULL DEFAULT ''",
      expires_at: "INTEGER NOT NULL DEFAULT 0",
      created_at: "INTEGER NOT NULL DEFAULT 0",
    },
  },
  contact_messages: {
    create: `CREATE TABLE IF NOT EXISTS contact_messages (
      id TEXT PRIMARY KEY,
      profile_id TEXT NOT NULL,
      username TEXT NOT NULL,
      email TEXT NOT NULL DEFAULT '',
      subject TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL,
      content_hash TEXT NOT NULL DEFAULT '',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      read_at INTEGER
    )`,
    columns: {
      id: "TEXT NOT NULL DEFAULT ''",
      profile_id: "TEXT NOT NULL DEFAULT ''",
      username: "TEXT NOT NULL DEFAULT ''",
      email: "TEXT NOT NULL DEFAULT ''",
      subject: "TEXT NOT NULL DEFAULT ''",
      body: "TEXT NOT NULL DEFAULT ''",
      content_hash: "TEXT NOT NULL DEFAULT ''",
      is_read: "INTEGER NOT NULL DEFAULT 0",
      created_at: "INTEGER NOT NULL DEFAULT 0",
      read_at: "INTEGER",
    },
  },
  duels: {
    create: `CREATE TABLE IF NOT EXISTS duels (
      id TEXT PRIMARY KEY,
      challenger_id TEXT NOT NULL,
      opponent_id TEXT NOT NULL,
      seed INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'open',
      challenger_score INTEGER,
      challenger_time_ms INTEGER,
      opponent_score INTEGER,
      opponent_time_ms INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`,
    columns: {
      id: "TEXT NOT NULL DEFAULT ''",
      challenger_id: "TEXT NOT NULL DEFAULT ''",
      opponent_id: "TEXT NOT NULL DEFAULT ''",
      seed: "INTEGER NOT NULL DEFAULT 0",
      status: "TEXT NOT NULL DEFAULT 'open'",
      challenger_score: "INTEGER",
      challenger_time_ms: "INTEGER",
      opponent_score: "INTEGER",
      opponent_time_ms: "INTEGER",
      created_at: "INTEGER NOT NULL DEFAULT 0",
      updated_at: "INTEGER NOT NULL DEFAULT 0",
    },
  },
  friendships: {
    create: `CREATE TABLE IF NOT EXISTS friendships (
      id TEXT PRIMARY KEY,
      requester_id TEXT NOT NULL,
      addressee_id TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      responded_at INTEGER
    )`,
    columns: {
      id: "TEXT NOT NULL DEFAULT ''",
      requester_id: "TEXT NOT NULL DEFAULT ''",
      addressee_id: "TEXT NOT NULL DEFAULT ''",
      status: "TEXT NOT NULL DEFAULT 'pending'",
      created_at: "INTEGER NOT NULL DEFAULT 0",
      updated_at: "INTEGER NOT NULL DEFAULT 0",
      responded_at: "INTEGER",
    },
  },
  blob_store: {
    create: `CREATE TABLE IF NOT EXISTS blob_store (
      key TEXT PRIMARY KEY,
      content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
      data_base64 TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )`,
    columns: {
      key: "TEXT NOT NULL DEFAULT ''",
      content_type: "TEXT NOT NULL DEFAULT 'application/octet-stream'",
      data_base64: "TEXT NOT NULL DEFAULT ''",
      created_at: "INTEGER NOT NULL DEFAULT 0",
    },
  },
};

const INDEXES = [
  "CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_key_idx ON profiles (username_key)",
  "CREATE UNIQUE INDEX IF NOT EXISTS profiles_email_key_idx ON profiles (email_key) WHERE email_key <> ''",
  "CREATE INDEX IF NOT EXISTS password_reset_requests_profile_idx ON password_reset_requests (profile_id)",
  "CREATE INDEX IF NOT EXISTS contact_messages_profile_created_idx ON contact_messages (profile_id, created_at)",
  "CREATE INDEX IF NOT EXISTS duels_challenger_idx ON duels (challenger_id, created_at)",
  "CREATE INDEX IF NOT EXISTS duels_opponent_idx ON duels (opponent_id, created_at)",
  "CREATE INDEX IF NOT EXISTS friendships_requester_idx ON friendships (requester_id, created_at)",
  "CREATE INDEX IF NOT EXISTS friendships_addressee_idx ON friendships (addressee_id, created_at)",
];

/** Create any missing table and add any missing column, in place.
 * Idempotent; safe to run on a fresh, current, or outdated
 * database, and safe to run concurrently from two requests (a
 * duplicate-column ALTER from the loser is ignored). Index
 * creation is best-effort (a legacy database with duplicate
 * usernames must not block sign-in over a unique index).
 *
 * Batched (2027-01-02): the sequential version cost ~50 D1 round
 * trips on every cold isolate — seconds on the first request
 * after each deploy, long enough for lyrics badges / sign-in to
 * look broken. CREATEs go in one batch, PRAGMAs in a second,
 * missing-column ALTERs in a third. Existing rows are never
 * touched: every statement is CREATE … IF NOT EXISTS or
 * ALTER … ADD COLUMN. */
export async function ensureSchema(db: D1Like): Promise<void> {
  const entries = Object.entries(TABLES);
  const runAll = async (statements: D1PreparedLike[]) => {
    if (!statements.length) return;
    if (db.batch) {
      await db.batch(statements);
      return;
    }
    for (const statement of statements) await statement.run();
  };

  await runAll(entries.map(([, def]) => db.prepare(def.create)));

  let pragmaResults: { name: string }[][];
  if (db.batch) {
    const batched = await db.batch(
      entries.map(([table]) => db.prepare(`PRAGMA table_info(${table})`)),
    );
    pragmaResults = entries.map(
      (_, i) => (batched[i]?.results ?? []) as { name: string }[],
    );
  } else {
    pragmaResults = [];
    for (const [table] of entries) {
      const { results } = await db
        .prepare(`PRAGMA table_info(${table})`)
        .all<{ name: string }>();
      pragmaResults.push(results);
    }
  }

  const alters: D1PreparedLike[] = [];
  entries.forEach(([table, def], i) => {
    const present = new Set((pragmaResults[i] ?? []).map((r) => r.name));
    for (const [column, definition] of Object.entries(def.columns)) {
      if (!present.has(column)) {
        alters.push(
          db.prepare(
            `ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`,
          ),
        );
      }
    }
  });
  try {
    await runAll(alters);
  } catch (error) {
    /* Two cold requests repairing at once: the loser gets
     * "duplicate column name". That means the column now exists —
     * exactly what we wanted — so only that error is swallowed,
     * and the ALTERs are retried one by one to surface any real
     * failure. */
    if (!/duplicate column/i.test(String(error))) throw error;
    for (const alter of alters) {
      try {
        await alter.run();
      } catch (retryError) {
        if (!/duplicate column/i.test(String(retryError)))
          throw retryError;
      }
    }
  }

  for (const index of INDEXES) {
    try {
      await db.prepare(index).run();
    } catch {
      // Best effort only; the app works without the index.
    }
  }
}
