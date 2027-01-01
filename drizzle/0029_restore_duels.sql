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
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS duels_challenger_idx ON duels (challenger_id, created_at);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS duels_opponent_idx ON duels (opponent_id, created_at);
