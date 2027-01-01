-- My Cantonese Materials — D1 schema repair (2027-01-01).
--
-- Why: a D1 database created by an earlier export can already have
-- `0001_init.sql` recorded as applied in a version that predated
-- the user-account tables (profiles, admin_account, …). Wrangler
-- never re-runs an edited migration, so the super-admin sign-in
-- then failed querying the missing `admin_account` table.
--
-- This migration re-declares the full current schema with
-- CREATE TABLE / INDEX IF NOT EXISTS: on the existing database it
-- creates exactly the missing tables and leaves every existing row
-- untouched; on a fresh database it is a no-op after 0001. Missing
-- columns on a partially-created table are additionally repaired
-- at Worker startup (cloudflare/worker/schema.ts).
-- Timestamps are epoch milliseconds, as in server/src/schema.ts.

CREATE TABLE IF NOT EXISTS learner_state (
  viewer_key TEXT PRIMARY KEY,
  lang TEXT NOT NULL DEFAULT 'en',
  xp INTEGER NOT NULL DEFAULT 0,
  progress_json TEXT NOT NULL DEFAULT '{}',
  lesson_prefs_json TEXT NOT NULL DEFAULT '{}',
  game_results_json TEXT NOT NULL DEFAULT '{}',
  srs_json TEXT NOT NULL DEFAULT '{}',
  learning_json TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS catalog_books (
  slot INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  meta TEXT NOT NULL DEFAULT '',
  deleted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS catalog_lessons (
  slot INTEGER PRIMARY KEY,
  book_slot INTEGER NOT NULL,
  vol INTEGER NOT NULL DEFAULT 1,
  n INTEGER NOT NULL DEFAULT 1,
  title_zh TEXT NOT NULL,
  title_en TEXT NOT NULL DEFAULT '',
  body_json TEXT NOT NULL DEFAULT '[]',
  deleted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS catalog_volumes (
  book_slot INTEGER NOT NULL,
  vol INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  deleted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (book_slot, vol)
);

CREATE TABLE IF NOT EXISTS vocab_overrides (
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
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS tts_cache (
  cache_key TEXT PRIMARY KEY,
  blob_key TEXT NOT NULL,
  provider TEXT NOT NULL,
  voice TEXT NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS sentence_translations (
  cache_key TEXT PRIMARY KEY,
  lang TEXT NOT NULL,
  line_id TEXT NOT NULL,
  source TEXT NOT NULL,
  translated TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS content_translations (
  lang TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  source TEXT NOT NULL,
  translated TEXT NOT NULL,
  PRIMARY KEY (lang, source_hash)
);

CREATE TABLE IF NOT EXISTS song_lyrics (
  video_id TEXT PRIMARY KEY,
  title TEXT NOT NULL DEFAULT '',
  artist TEXT NOT NULL DEFAULT '',
  lyrics_text TEXT NOT NULL,
  annotation_json TEXT NOT NULL DEFAULT '{}',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS profiles (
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
  session_token_hash TEXT NOT NULL DEFAULT '',
  session_expires_at INTEGER,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_login_at INTEGER
);
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_key_idx ON profiles (username_key);
CREATE UNIQUE INDEX IF NOT EXISTS profiles_email_key_idx ON profiles (email_key) WHERE email_key <> '';

CREATE TABLE IF NOT EXISTS admin_account (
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
);

CREATE TABLE IF NOT EXISTS password_reset_requests (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  username TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  code_hash TEXT NOT NULL DEFAULT '',
  code_expires_at INTEGER,
  code_attempts INTEGER NOT NULL DEFAULT 0,
  requested_at INTEGER NOT NULL,
  issued_at INTEGER,
  resolved_at INTEGER
);
CREATE INDEX IF NOT EXISTS password_reset_requests_profile_idx ON password_reset_requests (profile_id);

CREATE TABLE IF NOT EXISTS auth_challenges (
  id TEXT PRIMARY KEY,
  answer_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS contact_messages (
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
);
CREATE INDEX IF NOT EXISTS contact_messages_profile_created_idx ON contact_messages (profile_id, created_at);

CREATE TABLE IF NOT EXISTS duels (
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
);
CREATE INDEX IF NOT EXISTS duels_challenger_idx ON duels (challenger_id, created_at);
CREATE INDEX IF NOT EXISTS duels_opponent_idx ON duels (opponent_id, created_at);

-- Generated-voice audio when no R2 bucket is bound (Workers + D1 only).
CREATE TABLE IF NOT EXISTS blob_store (
  key TEXT PRIMARY KEY,
  content_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  data_base64 TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
