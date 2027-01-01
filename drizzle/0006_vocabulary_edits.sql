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
