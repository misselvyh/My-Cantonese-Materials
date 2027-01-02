-- Error log (Admin -> Error logs, Lam 2027-01-02): recent server /
-- client / auth / email / NMT / playlist failures, masked at write
-- time (never a password, one-time code, API key, session token,
-- full user email or personal data), de-duplicated by fingerprint,
-- retention bounded to the 500 most recent / 30 days.
-- Idempotent: safe on a fresh or existing D1 database, and the
-- Worker also self-repairs this table at runtime
-- (cloudflare/worker/schema.ts) if migrations were skipped.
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
CREATE INDEX IF NOT EXISTS error_logs_updated_idx ON error_logs (updated_at);
CREATE INDEX IF NOT EXISTS error_logs_fingerprint_idx ON error_logs (fingerprint, updated_at);
CREATE INDEX IF NOT EXISTS error_logs_source_idx ON error_logs (source, updated_at);
