-- Friendships (2027-01-01): add a friend by username or email,
-- request/accept flow. Admin accounts are never friends and never
-- duel opponents. CREATE TABLE IF NOT EXISTS: safe on the existing
-- D1 database and on a fresh one; the Worker self-repair
-- (cloudflare/worker/schema.ts) also creates it if migrations were
-- skipped.
CREATE TABLE IF NOT EXISTS friendships (
  id TEXT PRIMARY KEY,
  requester_id TEXT NOT NULL,
  addressee_id TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  responded_at INTEGER
);
CREATE INDEX IF NOT EXISTS friendships_requester_idx ON friendships (requester_id, created_at);
CREATE INDEX IF NOT EXISTS friendships_addressee_idx ON friendships (addressee_id, created_at);
