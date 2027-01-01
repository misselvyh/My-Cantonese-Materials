CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS tts_cache (
  cache_key TEXT PRIMARY KEY,
  blob_key TEXT NOT NULL,
  provider TEXT NOT NULL,
  voice TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
