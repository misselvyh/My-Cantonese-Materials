CREATE TABLE IF NOT EXISTS catalog_books (
  slot INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  meta TEXT NOT NULL DEFAULT '',
  deleted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS catalog_lessons (
  slot INTEGER PRIMARY KEY,
  book_slot INTEGER NOT NULL,
  vol INTEGER NOT NULL DEFAULT 1,
  n INTEGER NOT NULL DEFAULT 1,
  title_zh TEXT NOT NULL,
  title_en TEXT NOT NULL DEFAULT '',
  body_json TEXT NOT NULL DEFAULT '[]',
  deleted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS catalog_volumes (
  book_slot INTEGER NOT NULL,
  vol INTEGER NOT NULL,
  label TEXT NOT NULL DEFAULT '',
  deleted INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL,
  PRIMARY KEY (book_slot, vol)
);
