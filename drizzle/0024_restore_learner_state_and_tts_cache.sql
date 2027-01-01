CREATE TABLE IF NOT EXISTS learner_state (
  viewer_key TEXT PRIMARY KEY,
  lang TEXT NOT NULL DEFAULT 'en',
  xp INTEGER NOT NULL DEFAULT 0,
  progress_json TEXT NOT NULL DEFAULT '{}',
  lesson_prefs_json TEXT NOT NULL DEFAULT '{}',
  game_results_json TEXT NOT NULL DEFAULT '{}',
  srs_json TEXT NOT NULL DEFAULT '{}',
  learning_json TEXT NOT NULL DEFAULT '{}',
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS tts_cache (
  cache_key TEXT PRIMARY KEY,
  blob_key TEXT NOT NULL,
  provider TEXT NOT NULL,
  voice TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
