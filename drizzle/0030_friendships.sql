CREATE TABLE IF NOT EXISTS friendships (
  id TEXT PRIMARY KEY,
  requester_id TEXT NOT NULL,
  addressee_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  responded_at INTEGER
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS friendships_requester_idx ON friendships (requester_id, created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS friendships_addressee_idx ON friendships (addressee_id, created_at);
