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
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS contact_messages_profile_created_idx ON contact_messages (profile_id, created_at);
