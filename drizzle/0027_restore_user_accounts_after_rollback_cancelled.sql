CREATE TABLE IF NOT EXISTS profiles (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  username_key TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  gender TEXT NOT NULL DEFAULT '',
  birth_date TEXT NOT NULL DEFAULT '',
  nationality TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  email_key TEXT NOT NULL DEFAULT '',
  avatar INTEGER NOT NULL DEFAULT -1,
  is_admin INTEGER NOT NULL DEFAULT 0,
  session_token_hash TEXT NOT NULL DEFAULT '',
  session_expires_at INTEGER,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_login_at INTEGER
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS profiles_username_key_idx ON profiles (username_key);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS profiles_email_key_idx ON profiles (email_key) WHERE email_key <> '';
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS admin_account (
  id INTEGER PRIMARY KEY,
  username TEXT NOT NULL DEFAULT 'admin',
  password_hash TEXT NOT NULL,
  is_default INTEGER NOT NULL DEFAULT 1,
  email TEXT NOT NULL DEFAULT '',
  session_token_hash TEXT NOT NULL DEFAULT '',
  session_expires_at INTEGER,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  locked_until INTEGER,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  last_login_at INTEGER
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS password_reset_requests (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  username TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  code_hash TEXT NOT NULL DEFAULT '',
  code_expires_at INTEGER,
  code_attempts INTEGER NOT NULL DEFAULT 0,
  requested_at INTEGER NOT NULL,
  issued_at INTEGER,
  resolved_at INTEGER
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS password_reset_requests_profile_idx ON password_reset_requests (profile_id);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS auth_challenges (
  id TEXT PRIMARY KEY,
  answer_hash TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
