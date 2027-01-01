CREATE TABLE IF NOT EXISTS sentence_translations (
  cache_key TEXT PRIMARY KEY,
  lang TEXT NOT NULL,
  line_id TEXT NOT NULL,
  source TEXT NOT NULL,
  translated TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
