CREATE TABLE IF NOT EXISTS error_logs (
  id TEXT PRIMARY KEY,
  source TEXT NOT NULL DEFAULT 'server',
  level TEXT NOT NULL DEFAULT 'error',
  message TEXT NOT NULL DEFAULT '',
  code TEXT NOT NULL DEFAULT '',
  action TEXT NOT NULL DEFAULT '',
  page TEXT NOT NULL DEFAULT '',
  context TEXT NOT NULL DEFAULT '',
  fingerprint TEXT NOT NULL DEFAULT '',
  occurrences INTEGER NOT NULL DEFAULT 1,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS error_logs_updated_idx ON error_logs (updated_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS error_logs_fingerprint_idx ON error_logs (fingerprint, updated_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS error_logs_source_idx ON error_logs (source, updated_at);
