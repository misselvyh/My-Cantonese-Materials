CREATE TABLE IF NOT EXISTS content_translations (
  lang TEXT NOT NULL,
  source_hash TEXT NOT NULL,
  source TEXT NOT NULL,
  translated TEXT NOT NULL,
  PRIMARY KEY (lang, source_hash)
);
