import {
  index,
  integer,
  primaryKey,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

// One row per learner space (verified viewer identity): language, XP,
// lesson progress, display preferences (incl. avatar) and game results,
// saved between visits. On the public shared link there is no viewer
// identity and the client keeps progress on the visitor's device.
// Tables: learning progress, the content catalogue, caches,
// settings, song lyrics, user accounts, contact messages and duels.
export const learnerState = sqliteTable("learner_state", {
  viewerKey: text("viewer_key").primaryKey(),
  lang: text("lang").notNull().default("en"),
  xp: integer("xp").notNull().default(0),
  progressJson: text("progress_json").notNull().default("{}"),
  lessonPrefsJson: text("lesson_prefs_json").notNull().default("{}"),
  gameResultsJson: text("game_results_json").notNull().default("{}"),
  // Spaced-repetition memory for the games (per learner): item key ->
  // {box, due, seen, correct, wrong, lastAt}. Intervals grow after
  // correct answers and shrink after mistakes.
  srsJson: text("srs_json").notNull().default("{}"),
  // Marked words (à apprendre / favoris) and learning lists generated
  // from the vocabulary filters, per learner: {marked, lists}.
  learningJson: text("learning_json").notNull().default("{}"),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Admin-managed catalogue overlay. The built-in books/lessons ship in the
// client bundle at stable slots (books 0-1, lessons 0-40); rows here rename
// or replace them (same slot), hide them (deleted=1, restorable), or add
// new books (slot >= 2) and lessons (slot >= 41) without renumbering
// anything, so saved progress keys stay valid.
export const catalogBooks = sqliteTable("catalog_books", {
  slot: integer("slot").primaryKey(),
  title: text("title").notNull(),
  meta: text("meta").notNull().default(""),
  deleted: integer("deleted").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const catalogLessons = sqliteTable("catalog_lessons", {
  slot: integer("slot").primaryKey(),
  bookSlot: integer("book_slot").notNull(),
  vol: integer("vol").notNull().default(1),
  n: integer("n").notNull().default(1),
  titleZh: text("title_zh").notNull(),
  titleEn: text("title_en").notNull().default(""),
  bodyJson: text("body_json").notNull().default("[]"),
  deleted: integer("deleted").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

export const catalogVolumes = sqliteTable(
  "catalog_volumes",
  {
    bookSlot: integer("book_slot").notNull(),
    vol: integer("vol").notNull(),
    label: text("label").notNull().default(""),
    deleted: integer("deleted").notNull().default(0),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [primaryKey({ columns: [table.bookSlot, table.vol] })],
);

// Quick vocabulary edits made from the admin "Vocabulary" tab. One row
// per edited word, keyed by the word's original characters + jyutping
// (its identity in the built-in course / admin lessons). The override
// replaces characters, jyutping, meaning, category and CEFR level
// everywhere the word appears (vocabulary search, games, gloss,
// teacher additions); deleted=1 hides the word. Removing the row
// restores the original word exactly.
export const vocabOverrides = sqliteTable("vocab_overrides", {
  origChars: text("orig_chars").notNull(),
  origJyut: text("orig_jyut").notNull().default(""),
  chars: text("chars").notNull(),
  jyut: text("jyut").notNull().default(""),
  meaning: text("meaning").notNull().default(""),
  cat: text("cat").notNull().default(""),
  cefr: text("cefr").notNull().default(""),
  deleted: integer("deleted").notNull().default(0),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
}, (table) => [primaryKey({ columns: [table.origChars, table.origJyut] })]);

// Server-side settings (module settings, cached playlist, voice
// provider configuration if one was stored earlier). Stored values
// are never returned to clients; only a status summary is exposed.
export const appSettings = sqliteTable("app_settings", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Cache of generated-voice audio (Microsoft/AWS synthesis), stored as
// blobs so each line is synthesized — and billed — only once.
export const ttsCache = sqliteTable("tts_cache", {
  cacheKey: text("cache_key").primaryKey(),
  blobKey: text("blob_key").notNull(),
  provider: text("provider").notNull(),
  voice: text("voice").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Cache of sentence-by-sentence translations of every lesson dialogue /
// narration line, written like a teacher would (natural translation plus
// an optional short note when a particle or idiom needs explaining).
// Keyed by language + line id + source text, so an edited line re-translates.
export const sentenceTranslations = sqliteTable("sentence_translations", {
  cacheKey: text("cache_key").primaryKey(),
  lang: text("lang").notNull(),
  lineId: text("line_id").notNull(),
  source: text("source").notNull(),
  translated: text("translated").notNull(),
  note: text("note").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Cache of course-content translations (English vocabulary glosses, lesson
// titles and grammar notes rendered in French / Traditional Chinese), so
// each string is translated once and then served instantly to everyone.
export const contentTranslations = sqliteTable(
  "content_translations",
  {
    lang: text("lang").notNull(),
    sourceHash: text("source_hash").notNull(),
    source: text("source").notNull(),
    translated: text("translated").notNull(),
  },
  (table) => [primaryKey({ columns: [table.lang, table.sourceHash] })],
);

// Lyrics of the Cantopop playlist songs, managed by the administrator
// only (add / edit / delete, one entry per playlist track, keyed by
// its YouTube video id). Learners only ever see them displayed:
// characters, jyutping with superscript tones, translation, teacher's
// notes and key vocabulary. The annotation is computed in the app at
// save time by its preloaded offline jyutping / translation modules
// (never AI) and stored per interface language in annotation_json
// ({en|fr|zh: {lines, vocab}}).
export const songLyrics = sqliteTable("song_lyrics", {
  videoId: text("video_id").primaryKey(),
  title: text("title").notNull().default(""),
  artist: text("artist").notNull().default(""),
  lyricsText: text("lyrics_text").notNull(),
  annotationJson: text("annotation_json").notNull().default("{}"),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

/* ================= User accounts (restored 2027-01-01) =================
   Registration / sign-in and admin user management, as they were on
   2026-12-30, removed during the share-cleanup and restored at
   Lam's request. Learner progress lives in learner_state under
   `profile:<id>` (admin account: `profile:admin`).
   Passwords are PBKDF2-HMAC-SHA256 hashes (100 000 iterations, the
   shared-link runtime cap) with a per-account random salt; session
   tokens are stored only as SHA-256 hashes. Personal information
   (gender, birth date, nationality, email) is encrypted at rest
   with AES-256-GCM (key in app_settings, never returned to
   clients); email_key is a SHA-256 of the normalised address for
   the uniqueness check. */
export const profiles = sqliteTable("profiles", {
  id: text("id").primaryKey(),
  username: text("username").notNull(),
  usernameKey: text("username_key").notNull(),
  passwordHash: text("password_hash").notNull(),
  gender: text("gender").notNull().default(""),
  birthDate: text("birth_date").notNull().default(""),
  nationality: text("nationality").notNull().default(""),
  email: text("email").notNull().default(""),
  emailKey: text("email_key").notNull().default(""),
  avatar: integer("avatar").notNull().default(-1),
  isAdmin: integer("is_admin").notNull().default(0),
  // Roles (Lam, 2027-01-01): learner (0/0), admin (is_admin=1),
  // super-admin (is_admin=1 and is_super_admin=1). Only a
  // super-admin designates roles or deletes accounts; the
  // preconfigured "admin" account is permanently super-admin.
  isSuperAdmin: integer("is_super_admin").notNull().default(0),
  sessionTokenHash: text("session_token_hash").notNull().default(""),
  sessionExpiresAt: integer("session_expires_at", { mode: "timestamp_ms" }),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: integer("locked_until", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  lastLoginAt: integer("last_login_at", { mode: "timestamp_ms" }),
});

// The single administrator account ("admin"): created with the
// default password on first use, flagged is_default=1 until the
// password is changed (other admin actions stay blocked for that
// session until then). Its email is encrypted at rest like the
// learners' personal information.
export const adminAccount = sqliteTable("admin_account", {
  id: integer("id").primaryKey(),
  username: text("username").notNull().default("admin"),
  passwordHash: text("password_hash").notNull(),
  isDefault: integer("is_default").notNull().default(1),
  email: text("email").notNull().default(""),
  sessionTokenHash: text("session_token_hash").notNull().default(""),
  sessionExpiresAt: integer("session_expires_at", { mode: "timestamp_ms" }),
  failedAttempts: integer("failed_attempts").notNull().default(0),
  lockedUntil: integer("locked_until", { mode: "timestamp_ms" }),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  lastLoginAt: integer("last_login_at", { mode: "timestamp_ms" }),
});

// Password recovery (Lam, 2027-01-01): the one-time code is
// emailed automatically as soon as the learner asks, when an
// email provider is configured — status "emailed", no manual
// admin action, code never shown in Admin. The manual admin
// issuance (status "issued") is only the fallback when no
// provider is configured or the send fails; email_status /
// email_error / email_sent_at trace every automatic attempt so
// the failure is visible in Admin → Users. Only the code's
// SHA-256 hash is stored, 48 h expiry, 5 wrong attempts burn it,
// single use.
export const passwordResetRequests = sqliteTable("password_reset_requests", {
  id: text("id").primaryKey(),
  profileId: text("profile_id").notNull(),
  username: text("username").notNull(),
  status: text("status").notNull().default("pending"),
  codeHash: text("code_hash").notNull().default(""),
  codeExpiresAt: integer("code_expires_at", { mode: "timestamp_ms" }),
  codeAttempts: integer("code_attempts").notNull().default(0),
  requestedAt: integer("requested_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  issuedAt: integer("issued_at", { mode: "timestamp_ms" }),
  resolvedAt: integer("resolved_at", { mode: "timestamp_ms" }),
  emailStatus: text("email_status").notNull().default(""),
  emailError: text("email_error").notNull().default(""),
  emailSentAt: integer("email_sent_at", { mode: "timestamp_ms" }),
});

// Anti-bot arithmetic challenges (registration and contact
// messages only — never sign-in, Lam 2027-01-01): server-issued,
// single use, 10-minute expiry, only the SHA-256 hash of the
// answer is stored.
export const authChallenges = sqliteTable("auth_challenges", {
  id: text("id").primaryKey(),
  answerHash: text("answer_hash").notNull(),
  expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
});

// Contact messages (restored 2027-01-01): a signed-in learner writes
// to the administrator from the footer "Contact" form (subject +
// message, anti-bot check, 5/day/account, identical-message
// anti-duplicate for 1 h, max 3 links). The administrator is the
// only recipient: messages are read / marked read / deleted in
// Admin → Messages, never shown to other learners. Subject, body
// and the sender email snapshot are encrypted at rest
// (AES-256-GCM, like the profiles' personal information);
// content_hash (SHA-256 of subject+body) powers the anti-duplicate
// check without decrypting.
export const contactMessages = sqliteTable("contact_messages", {
  id: text("id").primaryKey(),
  profileId: text("profile_id").notNull(),
  username: text("username").notNull(),
  email: text("email").notNull().default(""),
  subject: text("subject").notNull().default(""),
  body: text("body").notNull(),
  contentHash: text("content_hash").notNull().default(""),
  isRead: integer("is_read").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" })
    .notNull()
    .$defaultFn(() => new Date()),
  readAt: integer("read_at", { mode: "timestamp_ms" }),
});

// Asynchronous duels (restored 2027-01-01): a signed-in learner (or
// the admin account, participant id "admin") challenges another
// account; both play the same 10 vocabulary questions generated
// from the shared seed, whenever they like — never a live
// simultaneous game. The higher score wins, the faster time breaks
// a tie. status stays "open" until the duel is declined by the
// opponent or cancelled by the challenger before the opponent has
// played; a completed duel is an open row with both scores set.
// Only usernames and avatars are ever shown to the other player.
export const duels = sqliteTable(
  "duels",
  {
    id: text("id").primaryKey(),
    challengerId: text("challenger_id").notNull(),
    opponentId: text("opponent_id").notNull(),
    seed: integer("seed").notNull(),
    status: text("status").notNull().default("open"),
    challengerScore: integer("challenger_score"),
    challengerTimeMs: integer("challenger_time_ms"),
    opponentScore: integer("opponent_score"),
    opponentTimeMs: integer("opponent_time_ms"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    index("duels_challenger_idx").on(table.challengerId, table.createdAt),
    index("duels_opponent_idx").on(table.opponentId, table.createdAt),
  ],
);

// Friendships (Lam, 2027-01-01): a learner adds a friend by
// username or email; the other account accepts or declines.
// Admin accounts (super-admin or promoted) are never friends and
// never duel opponents: they are hidden from the opponent pool.
// One row per pair, whichever direction the request went;
// status pending | accepted | declined. Email addresses are
// never exposed through friendships — lookup by email uses the
// hashed email_key and answers neutrally.
export const friendships = sqliteTable(
  "friendships",
  {
    id: text("id").primaryKey(),
    requesterId: text("requester_id").notNull(),
    addresseeId: text("addressee_id").notNull(),
    status: text("status").notNull().default("pending"),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    respondedAt: integer("responded_at", { mode: "timestamp_ms" }),
  },
  (table) => [
    index("friendships_requester_idx").on(
      table.requesterId,
      table.createdAt,
    ),
    index("friendships_addressee_idx").on(
      table.addresseeId,
      table.createdAt,
    ),
  ],
);

// Error log (Admin → Error logs, Lam 2027-01-02): recent server /
// client / auth / email / NMT / playlist failures for the admin
// panel. Every free-text field is masked at write time (see
// server/src/error-log.ts): never a password, one-time code, API
// key, session token, full user email or personal data.
// Identical failures inside a short window bump `occurrences`
// and `updated_at` (last seen) instead of adding rows
// (fingerprint de-duplication / anti-spam). Retention is bounded
// (500 most recent, 30 days) and purged on write. Read / clear
// are admin-session only, enforced in the actions.
export const errorLogs = sqliteTable(
  "error_logs",
  {
    id: text("id").primaryKey(),
    source: text("source", {
      enum: ["server", "client", "auth", "email", "nmt", "playlist", "lyrics"],
    })
      .notNull()
      .default("server"),
    level: text("level", { enum: ["info", "warn", "error"] })
      .notNull()
      .default("error"),
    message: text("message").notNull().default(""),
    code: text("code").notNull().default(""),
    action: text("action").notNull().default(""),
    page: text("page").notNull().default(""),
    context: text("context").notNull().default(""),
    fingerprint: text("fingerprint").notNull().default(""),
    occurrences: integer("occurrences").notNull().default(1),
    createdAt: integer("created_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => [
    index("error_logs_updated_idx").on(table.updatedAt),
    index("error_logs_fingerprint_idx").on(
      table.fingerprint,
      table.updatedAt,
    ),
    index("error_logs_source_idx").on(table.source, table.updatedAt),
  ],
);
