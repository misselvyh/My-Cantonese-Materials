import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, desc, eq, inArray, isNull, or } from "drizzle-orm";
import * as schema from "./schema";
import { CONTENT_STRINGS } from "./content-strings";
import { SENTENCE_LESSONS } from "./sentence-lines";
import {
  ERROR_LOG_CLIENT_MAX_PER_MINUTE,
  ERROR_LOG_DEDUPE_WINDOW_MS,
  errorLogIdsToPurge,
  matchesErrorLogFilter,
  sanitizeErrorLog,
  type ErrorLogInput,
} from "./error-log";

// User accounts (restored 2027-01-01 at Lam's request, cancelling
// the share-cleanup): registration / sign-in on the Profile tab
// (username "admin" = the administrator account, any other username
// = a learner profile with individual saved progress), admin user
// management (Admin → Users), administrator-assisted password
// recovery. Guests keep the automatic learner space: verified Muse
// viewer identity, or progress kept on the device from the shared
// link. Administration: verified Space owner, signed-in admin
// account, or a profile an admin promoted — enforced server-side.

const progressSchema = z.object({
  done: z.record(z.string(), z.number()).default({}),
  visited: z.record(z.string(), z.number()).default({}),
  linesHeard: z.record(z.string(), z.record(z.string(), z.number())).default({}),
  lastLesson: z.number().int().min(-1).max(200).default(-1),
});

const lessonPrefsSchema = z.object({
  speed: z.number().min(0.25).max(2).default(1),
  // Set once the learner has seen the x1 default; afterwards their chosen
  // speed (including 0.85) is preserved as-is.
  speedV2: z.boolean().default(false),
  chars: z.boolean().default(true),
  jyut: z.boolean().default(true),
  trad: z.boolean().default(true),
  gloss: z.boolean().default(false),
  // Show the sentence-by-sentence translation for the whole lesson.
  trans: z.boolean().default(false),
  // Lyrics display, like a lesson: jyutping, translation, vocabulary
  // and teacher's notes can each be shown or hidden in the lyrics
  // modal. All shown by default (the previous fixed display).
  lyricsChars: z.boolean().default(true),
  lyricsJyut: z.boolean().default(true),
  lyricsTrans: z.boolean().default(true),
  lyricsVocab: z.boolean().default(true),
  lyricsNotes: z.boolean().default(true),
  // Colour theme: the memorised light / dark / sober masculine
  // (dark) / sober masculine light choice. "auto" only remains in
  // the enum so preferences saved before its removal still parse;
  // the client turns it into light.
  theme: z.enum(["auto", "light", "dark", "masculine", "masculine-light"]).default("light"),
  // Chosen learner-space avatar (0-15, -1 = none), part of the saved
  // preferences so it follows the progress without any form.
  avatar: z.number().int().min(-1).max(15).default(-1),
  // Text size A− / A+ (90 %–125 % in bounded steps, applied through
  // the --font-scale CSS variable; the client snaps to a step).
  fontScale: z.number().min(0.9).max(1.25).default(1),
});

const gameResultsSchema = z.record(
  z.string(),
  z.object({
    plays: z.number().int().min(0),
    best: z.number().min(0),
    last: z.number().min(0),
    total: z.number().min(0),
    lastAt: z.string().nullable(),
  }),
);

const srsSchema = z.record(
  z.string().max(200),
  z.object({
    box: z.number().int().min(0).max(10),
    due: z.number().min(0),
    seen: z.number().int().min(0),
    correct: z.number().int().min(0),
    wrong: z.number().int().min(0),
    lastAt: z.number().min(0),
  }),
);

// Marked words ("à apprendre") and learning lists generated from the
// vocabulary filters, per learner. Word keys are "characters|jyutping".
const learningSchema = z
  .object({
    marked: z.record(z.string().max(200), z.number().min(0)).default({}),
    lists: z
      .array(
        z.object({
          id: z.string().min(1).max(64),
          name: z.string().min(1).max(120),
          createdAt: z.number().min(0),
          filters: z.string().max(300).default(""),
          wordKeys: z.array(z.string().max(200)).max(2500),
        }),
      )
      .max(60)
      .default([]),
  })
  .default({ marked: {}, lists: [] });

const stateSchema = z.object({
  lang: z.enum(["en", "fr", "zh"]),
  xp: z.number().int().min(0).max(10_000_000),
  progress: progressSchema,
  lessonPrefs: lessonPrefsSchema,
  gameResults: gameResultsSchema,
  // Spaced-repetition memory, per learner space.
  srs: srsSchema.default({}),
  // Marked words + learning lists, per learner.
  learning: learningSchema,
});

const DEFAULT_STATE: z.infer<typeof stateSchema> = {
  lang: "en",
  xp: 0,
  progress: { done: {}, visited: {}, linesHeard: {}, lastLesson: -1 },
  lessonPrefs: { speed: 1, speedV2: true, chars: true, jyut: true, trad: true, gloss: false, trans: false, lyricsChars: true, lyricsJyut: true, lyricsTrans: true, lyricsVocab: true, lyricsNotes: true, theme: "light", avatar: -1, fontScale: 1 },
  gameResults: {},
  srs: {},
  learning: { marked: {}, lists: [] },
};

function parseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

/* ================= Learner space (automatic) =================
   The learner space opens by itself. A verified Muse viewer
   identity (local userId / peer museId) keys the saved progress;
   the public shared link provides no viewer identity, so the
   client keeps that visitor's progress on their device instead.
   Nothing is typed or displayed about anyone. */
function viewerStateKey(ctx: Ctx): string | null {
  const v = ctx.viewer;
  if (!v) return null;
  if (v.source === "local") {
    const id = v.onBehalfOf?.museId ?? v.userId;
    return id ? `viewer:${id}` : null;
  }
  if (v.source === "peer") return v.museId ? `viewer:${v.museId}` : null;
  return null; // cloudflare shared link: device-kept progress
}

/* True when Muse verified who is viewing (owner or connection).
   Gates the optional online refinements (AI tool, new voice
   synthesis, non-catalogue sentence translation) so the public
   link cannot spend them freely; offline features stay open. */
function verifiedViewer(ctx: Ctx): boolean {
  return viewerStateKey(ctx) !== null || Boolean(ctx.viewer?.isOwner);
}

function randomHex(bytes: number): string {
  const buf = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(buf);
  return [...buf].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* ================= User accounts & administration =================
   Registration / sign-in and admin user management, restored
   2027-01-01 at Lam's request (they were removed during the
   share-cleanup; she cancelled that cleanup and asked for the
   accounts back, knowing the public link may be blocked again).

   One sign-in / registration form for everyone (Profile tab):
   username "admin" is the single administrator account, any other
   username is a learner profile with individual saved progress
   (learner_state key `profile:<id>`, admin: `profile:admin`).
   Guests keep the automatic learner space (verified Muse viewer
   identity, or progress kept on the device from the shared link).
   Administration (Lam, 2027-01-01: "Panel Admin seulement visible
   et accessible pour utilisateurs aux droits admin / Préconfigurer
   Super-admin"): the Admin panel is visible and accessible only to
   a signed-in account with admin rights — the preconfigured
   super-admin account "admin" (created automatically on first
   load, in every copy incl. Cloudflare; default password must be
   changed before the panel opens) or a learner profile an admin
   promoted. No owner bypass: opening the app in the owner's Muse
   no longer shows the panel by itself; the owner keeps only the
   super-admin password recovery / first-sign-in exemption.

   Security (as on 2026-12-30): PBKDF2-HMAC-SHA256 password hashes,
   100 000 iterations (the shared-link runtime cap), random salt per
   account; session tokens stored only as SHA-256 hashes, expiring
   (90 days learner, 30 days admin), one active session per account;
   progressive lockout (5th failure → 5 min, doubling to 60 min);
   generic sign-in errors with a dummy verification for unknown
   usernames; constant-time comparisons; anti-bot arithmetic
   challenge (server-issued, single use, 10 min) at registration
   only (and on contact messages) — never at sign-in (Lam,
   2027-01-01); personal information encrypted at
   rest (AES-256-GCM, key in app_settings, never sent to clients —
   it protects against a partial leak of the profiles table, not a
   full database compromise, as there is no external key vault in
   this runtime). While the admin password is still the default,
   signing in as admin from outside the owner's Muse additionally
   requires the one-time setup/recovery code issued to the owner
   through her Muse (only its SHA-256 hash is in this source); the
   same code with the default password also recovers a forgotten
   custom admin password by resetting it to the default, with a
   forced change. */
const ADMIN_SETUP_CODE_HASH =
  "367c9fc0ce95bd803101cfa159f8e978f62046e67f5bcd3f8c92980ab8abab18";
const PBKDF2_ITERATIONS = 100_000;
const authTokenSchema = z.string().trim().max(200).optional();

type ProfileRow = typeof schema.profiles.$inferSelect;
type AdminRow = typeof schema.adminAccount.$inferSelect;
type Session =
  | { kind: "admin"; admin: AdminRow }
  | { kind: "profile"; profile: ProfileRow };

const publicUserSchema = z.object({
  id: z.string(),
  username: z.string(),
  gender: z.string(),
  birthDate: z.string(),
  nationality: z.string(),
  email: z.string(),
  avatar: z.number(),
  isAdmin: z.boolean(),
  isSuperAdmin: z.boolean(),
  mustChangePassword: z.boolean(),
  createdAt: z.string(),
  lastLoginAt: z.string().nullable(),
});
type PublicUser = z.infer<typeof publicUserSchema>;

function timingSafeEqual(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) {
    diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  }
  return diff === 0;
}

function bytesToB64(bytes: Uint8Array): string {
  let bin = "";
  for (let i = 0; i < bytes.length; i += 0x8000) {
    bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(bin);
}
function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function pbkdf2Hex(
  password: string,
  salt: Uint8Array,
  iterations: number,
): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await globalThis.crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: salt.buffer as ArrayBuffer, iterations },
    key,
    256,
  );
  return [...new Uint8Array(bits)]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  globalThis.crypto.getRandomValues(salt);
  const hash = await pbkdf2Hex(password, salt, PBKDF2_ITERATIONS);
  return `pbkdf2$${PBKDF2_ITERATIONS}$${bytesToB64(salt)}$${hash}`;
}

async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Math.min(
    Math.max(Number(parts[1]) || 0, 1),
    PBKDF2_ITERATIONS,
  );
  let salt: Uint8Array;
  try {
    salt = b64ToBytes(parts[2] ?? "");
  } catch {
    return false;
  }
  const hash = await pbkdf2Hex(password, salt, iterations);
  return timingSafeEqual(hash, parts[3] ?? "");
}

/* Fixed dummy hash so an unknown username costs the same
   verification time as a real account (no user enumeration). */
const DUMMY_PASSWORD_HASH =
  "pbkdf2$100000$AAAAAAAAAAAAAAAAAAAAAA==$0000000000000000000000000000000000000000000000000000000000000000";

const COMMON_PASSWORDS = new Set([
  "password", "password1", "12345678", "123456789", "qwerty123",
  "azerty123", "motdepasse", "cantonese", "cantonais", "hongkong",
  "admin123", "letmein1", "iloveyou", "welcome1", "abc12345",
]);

function validateNewPassword(
  password: string,
  username: string,
  admin: boolean,
): void {
  const min = admin ? 10 : 8;
  if (password.length < min)
    throw new Error(
      `The password must be at least ${min} characters long.`,
    );
  if (!/[A-Za-zÀ-ÿ]/.test(password) || !/[0-9]/.test(password))
    throw new Error("The password must contain a letter and a digit.");
  if (password.toLowerCase() === username.trim().toLowerCase())
    throw new Error("The password cannot be the username.");
  if (COMMON_PASSWORDS.has(password.toLowerCase()))
    throw new Error("This password is too common; choose another one.");
}

function normalizeUsername(raw: string): string {
  return raw.normalize("NFC").trim().replace(/\s+/g, " ");
}
function usernameKeyOf(raw: string): string {
  return normalizeUsername(raw).toLowerCase();
}
function normalizeEmail(raw: string): string {
  return raw.normalize("NFC").trim().toLowerCase();
}

/* --- Personal-information encryption at rest (AES-256-GCM) --- */
let encryptionKeyCache: CryptoKey | null = null;
async function profileEncryptionKey(ctx: Ctx): Promise<CryptoKey> {
  if (encryptionKeyCache) return encryptionKeyCache;
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select()
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, "profile_encryption_key_v1"))
    .limit(1);
  let raw: Uint8Array;
  if (row && row.value) {
    raw = b64ToBytes(row.value);
  } else {
    raw = new Uint8Array(32);
    globalThis.crypto.getRandomValues(raw);
    const values = {
      key: "profile_encryption_key_v1",
      value: bytesToB64(raw),
      updatedAt: new Date(),
    };
    await db
      .insert(schema.appSettings)
      .values(values)
      .onConflictDoUpdate({ target: schema.appSettings.key, set: values });
  }
  encryptionKeyCache = await globalThis.crypto.subtle.importKey(
    "raw",
    raw.buffer as ArrayBuffer,
    { name: "AES-GCM" },
    false,
    ["encrypt", "decrypt"],
  );
  return encryptionKeyCache;
}

async function encryptField(ctx: Ctx, value: string): Promise<string> {
  if (!value) return "";
  const key = await profileEncryptionKey(ctx);
  const iv = new Uint8Array(12);
  globalThis.crypto.getRandomValues(iv);
  const ct = await globalThis.crypto.subtle.encrypt(
    { name: "AES-GCM", iv: iv.buffer as ArrayBuffer },
    key,
    new TextEncoder().encode(value),
  );
  return `enc:v1:${bytesToB64(iv)}:${bytesToB64(new Uint8Array(ct))}`;
}

async function decryptField(ctx: Ctx, value: string): Promise<string> {
  if (!value) return "";
  if (!value.startsWith("enc:v1:")) return value; // legacy plain row
  const [, , ivB64, ctB64] = value.split(":");
  try {
    const key = await profileEncryptionKey(ctx);
    const plain = await globalThis.crypto.subtle.decrypt(
      { name: "AES-GCM", iv: b64ToBytes(ivB64 ?? "").buffer as ArrayBuffer },
      key,
      b64ToBytes(ctB64 ?? "").buffer as ArrayBuffer,
    );
    return new TextDecoder().decode(plain);
  } catch {
    return "";
  }
}

async function publicProfile(
  ctx: Ctx,
  profile: ProfileRow,
): Promise<PublicUser> {
  const [gender, birthDate, nationality, email] = await Promise.all([
    decryptField(ctx, profile.gender),
    decryptField(ctx, profile.birthDate),
    decryptField(ctx, profile.nationality),
    decryptField(ctx, profile.email),
  ]);
  return {
    id: profile.id,
    username: profile.username,
    gender,
    birthDate,
    nationality,
    email,
    avatar: profile.avatar,
    isAdmin: profile.isAdmin === 1 || profile.isSuperAdmin === 1,
    isSuperAdmin: profile.isSuperAdmin === 1,
    mustChangePassword: false,
    createdAt: profile.createdAt.toISOString(),
    lastLoginAt: profile.lastLoginAt
      ? profile.lastLoginAt.toISOString()
      : null,
  };
}

/* The admin account has no avatar column: its chosen avatar lives
   in its saved preferences (learner_state "profile:admin"), like
   its progress — read it back so the super-admin shows the chosen
   portrait in Profile, Admin → Users and duels. */
async function adminAvatar(ctx: Ctx): Promise<number> {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select({ lessonPrefsJson: schema.learnerState.lessonPrefsJson })
    .from(schema.learnerState)
    .where(eq(schema.learnerState.viewerKey, "profile:admin"))
    .limit(1);
  if (!row) return -1;
  const prefs = parseJson<{ avatar?: number }>(row.lessonPrefsJson, {});
  return typeof prefs.avatar === "number" &&
    prefs.avatar >= -1 &&
    prefs.avatar <= 15
    ? prefs.avatar
    : -1;
}

async function saveAdminAvatar(ctx: Ctx, avatar: number): Promise<void> {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select()
    .from(schema.learnerState)
    .where(eq(schema.learnerState.viewerKey, "profile:admin"))
    .limit(1);
  const prefs = {
    ...DEFAULT_STATE.lessonPrefs,
    ...(row
      ? parseJson<Record<string, unknown>>(row.lessonPrefsJson, {})
      : {}),
    avatar,
  };
  if (row) {
    await db
      .update(schema.learnerState)
      .set({
        lessonPrefsJson: JSON.stringify(prefs),
        updatedAt: new Date(),
      })
      .where(eq(schema.learnerState.viewerKey, "profile:admin"));
  } else {
    await db.insert(schema.learnerState).values({
      viewerKey: "profile:admin",
      lang: DEFAULT_STATE.lang,
      xp: 0,
      progressJson: JSON.stringify(DEFAULT_STATE.progress),
      lessonPrefsJson: JSON.stringify(prefs),
      gameResultsJson: "{}",
      srsJson: "{}",
      learningJson: JSON.stringify(DEFAULT_STATE.learning),
      updatedAt: new Date(),
    });
  }
}

async function publicAdmin(ctx: Ctx, admin: AdminRow): Promise<PublicUser> {
  return {
    id: "admin",
    username: "admin",
    gender: "",
    birthDate: "",
    nationality: "",
    email: await decryptField(ctx, admin.email),
    avatar: await adminAvatar(ctx),
    isAdmin: true,
    isSuperAdmin: true,
    mustChangePassword: admin.isDefault === 1,
    createdAt: admin.createdAt.toISOString(),
    lastLoginAt: admin.lastLoginAt ? admin.lastLoginAt.toISOString() : null,
  };
}

/* ================= Error log (Admin → Error logs) =================
   Lam, 2027-01-02: "Dans panel admin ajouter fonctionnalité pour
   visualiser les logs d'erreurs". Capture is real and shared by
   Muse and Cloudflare (same actions code): action failures via
   the wrapper at the bottom of this file, authentication
   failures and one-time-code email failures at their source,
   client errors (window.onerror / unhandledrejection, playlist
   player, NMT download) via the bounded reportClientError
   action, and Worker-level failures in cloudflare/worker.
   Every field is masked at write time (error-log.ts): never a
   password, one-time code, API key, session token, full user
   email or personal data — callers pass only action / page /
   error code / provider / account kind. Identical failures in
   the dedupe window bump occurrences; retention is the 500 most
   recent events / 30 days, purged on write. Recording never
   throws: logging must not break the request it describes. */
async function purgeErrorLogs(ctx: Ctx): Promise<void> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select({ id: schema.errorLogs.id, updatedAt: schema.errorLogs.updatedAt })
    .from(schema.errorLogs)
    .orderBy(desc(schema.errorLogs.updatedAt));
  const purge = errorLogIdsToPurge(
    rows.map((r) => ({ id: r.id, updatedAtMs: r.updatedAt.getTime() })),
    Date.now(),
  );
  if (purge.length)
    await db
      .delete(schema.errorLogs)
      .where(inArray(schema.errorLogs.id, purge));
}

async function recordErrorLog(
  ctx: Ctx,
  input: ErrorLogInput,
): Promise<boolean> {
  try {
    const entry = sanitizeErrorLog(input);
    const db = ctx.db<typeof schema>();
    const now = new Date();
    const [recent] = await db
      .select()
      .from(schema.errorLogs)
      .where(eq(schema.errorLogs.fingerprint, entry.fingerprint))
      .orderBy(desc(schema.errorLogs.updatedAt))
      .limit(1);
    if (
      recent &&
      now.getTime() - recent.updatedAt.getTime() <
        ERROR_LOG_DEDUPE_WINDOW_MS
    ) {
      await db
        .update(schema.errorLogs)
        .set({
          occurrences: recent.occurrences + 1,
          updatedAt: now,
          context: entry.context || recent.context,
          page: entry.page || recent.page,
        })
        .where(eq(schema.errorLogs.id, recent.id));
    } else {
      await db.insert(schema.errorLogs).values({
        id: randomHex(16),
        source: entry.source,
        level: entry.level,
        message: entry.message,
        code: entry.code,
        action: entry.action,
        page: entry.page,
        context: entry.context,
        fingerprint: entry.fingerprint,
        occurrences: 1,
        createdAt: now,
        updatedAt: now,
      });
    }
    await purgeErrorLogs(ctx);
    return true;
  } catch {
    return false; // logging never breaks the original request
  }
}

/* ================= Automatic one-time-code email =================
   Lam, 2027-01-01: "Automatisation envoi one-time code ? (via un
   email non existant ou mail type do-not-reply ?)". Honest answer,
   enforced here: an invented / non-existent From is rejected by
   providers and by receiving servers (SPF/DKIM/DMARC), so no fake
   sender is ever used. A do-not-reply@ address only works on a
   domain the sender has verified with the provider (SPF + DKIM
   DNS records); without a domain, Brevo can send from one verified
   sender address (confirmation link clicked in that mailbox),
   while Resend without a verified domain only delivers test mail
   to the account owner. The automation is therefore real but
   configurable: provider (Brevo or Resend, both free tiers,
   plain HTTPS fetch — Cloudflare Workers compatible), sender
   name/address and API key are set in Admin → Users (key stored
   AES-256-GCM-encrypted in app_settings, never returned to
   clients, never in code, backup or zip) or, on Cloudflare, via
   Worker secrets (EMAIL_PROVIDER / BREVO_API_KEY /
   RESEND_API_KEY / EMAIL_FROM / EMAIL_FROM_NAME, injected by
   cloudflare/worker/index.ts). With no provider configured —
   or if the provider refuses the send — nothing is faked: the
   request stays pending and the administrator issues the code
   manually from Admin → Users, exactly as before. */
type EmailProvider = "none" | "brevo" | "resend";
interface EmailSettings {
  provider: EmailProvider;
  fromEmail: string;
  fromName: string;
  apiKey: string;
  source: "env" | "admin" | "none";
}
const EMAIL_SETTINGS_KEY = "email_provider_v1";
const emailStatusSchema = z.object({
  provider: z.enum(["none", "brevo", "resend"]),
  fromEmail: z.string(),
  fromName: z.string(),
  configured: z.boolean(),
  apiKeySet: z.boolean(),
  source: z.enum(["env", "admin", "none"]),
});

function emailEnvOverride(): EmailSettings | null {
  const env = (
    globalThis as {
      __MCM_EMAIL_ENV__?: {
        provider?: string;
        apiKey?: string;
        fromEmail?: string;
        fromName?: string;
      };
    }
  ).__MCM_EMAIL_ENV__;
  if (!env) return null;
  const provider: EmailProvider =
    env.provider === "brevo" || env.provider === "resend"
      ? env.provider
      : "none";
  const apiKey = (env.apiKey ?? "").trim();
  const fromEmail = normalizeEmail(env.fromEmail ?? "");
  if (provider === "none" || !apiKey || !fromEmail) return null;
  return {
    provider,
    fromEmail,
    fromName: (env.fromName ?? "").trim() || "My Cantonese Materials",
    apiKey,
    source: "env",
  };
}

async function loadEmailSettings(ctx: Ctx): Promise<EmailSettings> {
  const env = emailEnvOverride();
  if (env) return env;
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select()
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, EMAIL_SETTINGS_KEY))
    .limit(1);
  const empty: EmailSettings = {
    provider: "none",
    fromEmail: "",
    fromName: "My Cantonese Materials",
    apiKey: "",
    source: "none",
  };
  if (!row) return empty;
  const parsed = parseJson<{
    provider?: string;
    fromEmail?: string;
    fromName?: string;
    apiKeyEnc?: string;
  }>(row.value, {});
  const provider: EmailProvider =
    parsed.provider === "brevo" || parsed.provider === "resend"
      ? parsed.provider
      : "none";
  return {
    provider,
    fromEmail: normalizeEmail(parsed.fromEmail ?? ""),
    fromName: (parsed.fromName ?? "").trim() || "My Cantonese Materials",
    apiKey: parsed.apiKeyEnc
      ? await decryptField(ctx, parsed.apiKeyEnc)
      : "",
    source: "admin",
  };
}

function emailConfigured(s: EmailSettings): boolean {
  return (
    s.provider !== "none" &&
    Boolean(s.apiKey) &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.fromEmail)
  );
}

function emailStatus(s: EmailSettings): z.infer<typeof emailStatusSchema> {
  return {
    provider: s.provider,
    fromEmail: s.fromEmail,
    fromName: s.fromName,
    configured: emailConfigured(s),
    apiKeySet: Boolean(s.apiKey),
    source: s.source,
  };
}

async function saveEmailSettings(
  ctx: Ctx,
  settings: {
    provider: EmailProvider;
    fromEmail: string;
    fromName: string;
    apiKeyEnc: string;
  },
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const values = {
    key: EMAIL_SETTINGS_KEY,
    value: JSON.stringify(settings),
    updatedAt: new Date(),
  };
  await db
    .insert(schema.appSettings)
    .values(values)
    .onConflictDoUpdate({ target: schema.appSettings.key, set: values });
}

/* One real send through the configured provider. Never throws and
   never pretends: {sent:false, error} when unconfigured or when
   the provider refuses (unverified sender/domain, bad key, quota),
   so callers can fall back to the manual admin-issued code. The
   API key and the message body are never logged or returned. */
async function sendProviderEmail(
  ctx: Ctx,
  mail: { to: string; subject: string; text: string },
): Promise<{ sent: boolean; provider: EmailProvider; error: string }> {
  const settings = await loadEmailSettings(ctx);
  /* Error log (Admin → Error logs): every failed send is recorded
     with provider + refusal only — never the recipient, the
     message body (it carries the one-time code) or the API key. */
  const fail = async (error: string) => {
    await recordErrorLog(ctx, {
      source: "email",
      level: error === "not_configured" ? "warn" : "error",
      message: `Email send failed (${settings.provider}): ${error}`,
      code: error.startsWith("HTTP ")
        ? `EMAIL_HTTP_${error.slice(5, 8)}`
        : `EMAIL_${error.toUpperCase()}`,
      action: "sendProviderEmail",
      context: { provider: settings.provider },
    });
    return { sent: false, provider: settings.provider, error };
  };
  if (!emailConfigured(settings)) return fail("not_configured");
  const to = normalizeEmail(mail.to);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to))
    return fail("invalid_recipient");
  try {
    const res =
      settings.provider === "brevo"
        ? await fetch("https://api.brevo.com/v3/smtp/email", {
            method: "POST",
            headers: {
              "api-key": settings.apiKey,
              accept: "application/json",
              "content-type": "application/json",
            },
            body: JSON.stringify({
              sender: { name: settings.fromName, email: settings.fromEmail },
              to: [{ email: to }],
              subject: mail.subject,
              textContent: mail.text,
            }),
            signal: AbortSignal.timeout(10_000),
          })
        : await fetch("https://api.resend.com/emails", {
            method: "POST",
            headers: {
              authorization: `Bearer ${settings.apiKey}`,
              "content-type": "application/json",
            },
            body: JSON.stringify({
              from: `${settings.fromName} <${settings.fromEmail}>`,
              to: [to],
              subject: mail.subject,
              text: mail.text,
            }),
            signal: AbortSignal.timeout(10_000),
          });
    if (res.ok) return { sent: true, provider: settings.provider, error: "" };
    let detail = "";
    try {
      const body = (await res.json()) as {
        message?: string;
        error?: string;
      };
      detail = String(body.message ?? body.error ?? "").slice(0, 200);
    } catch {
      detail = "";
    }
    return fail(`HTTP ${res.status}${detail ? `: ${detail}` : ""}`);
  } catch (error) {
    return fail(
      error instanceof Error
        ? `network: ${error.message}`.slice(0, 200)
        : "network error",
    );
  }
}

/* Trilingual one-time-code email (the learner's interface language
   is not known server-side at reset time). */
function resetCodeEmail(username: string, code: string) {
  return {
    subject:
      "Your password reset code / Ton code de réinitialisation / 密碼重設代碼 — My Cantonese Materials",
    text: [
      `Hello ${username},`,
      "",
      `Here is your one-time code to set a new password in My Cantonese Materials: ${code}`,
      "Open the app, go to Profile → Forgot your password? → I have a code, and enter your username, this code and your new password. The code is valid for 48 hours and can be used once. If you did not ask for it, ignore this email.",
      "",
      `Bonjour ${username},`,
      "",
      `Voici ton code à usage unique pour définir un nouveau mot de passe dans My Cantonese Materials : ${code}`,
      "Ouvre l'app, va dans Profil → Mot de passe oublié ? → J'ai un code, puis entre ton nom d'utilisateur, ce code et ton nouveau mot de passe. Le code est valable 48 heures et ne peut servir qu'une fois. Si tu ne l'as pas demandé, ignore cet e-mail.",
      "",
      `${username} 你好，`,
      "",
      `呢個係你喺 My Cantonese Materials 設定新密碼嘅一次性代碼：${code}`,
      "打開個 app，去個人檔案 → 忘記密碼？ → 我有代碼，輸入用戶名、呢個代碼同新密碼。代碼有效 48 小時，只可以用一次。如果你冇申請過，唔使理呢封電郵。",
      "",
      "Lam — My Cantonese Materials",
    ].join("\n"),
  };
}

/* Issues a fresh one-time code for a profile (cancelling any
   pending/issued/emailed one): 8 unambiguous characters, only its
   SHA-256 hash stored, 48-hour expiry. Shared by the automatic
   email path (status "emailed": sent on the learner's request, no
   manual action, code never shown in Admin) and the manual
   Admin → Users fallback (status "issued"). */
async function issueResetCodeForProfile(
  ctx: Ctx,
  profile: ProfileRow,
  opts: { status?: string; emailStatus?: string; emailError?: string } = {},
): Promise<{ code: string; requestId: string }> {
  const db = ctx.db<typeof schema>();
  const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  const bytes = new Uint8Array(8);
  globalThis.crypto.getRandomValues(bytes);
  const code = [...bytes]
    .map((b) => alphabet[b % alphabet.length])
    .join("");
  const now = new Date();
  const existing = await db
    .select()
    .from(schema.passwordResetRequests)
    .where(eq(schema.passwordResetRequests.profileId, profile.id))
    .orderBy(desc(schema.passwordResetRequests.requestedAt));
  for (const r of existing) {
    if (r.status === "pending" || r.status === "issued" || r.status === "emailed")
      await db
        .update(schema.passwordResetRequests)
        .set({ status: "cancelled", codeHash: "", resolvedAt: now })
        .where(eq(schema.passwordResetRequests.id, r.id));
  }
  const requestId = randomHex(16);
  await db.insert(schema.passwordResetRequests).values({
    id: requestId,
    profileId: profile.id,
    username: profile.username,
    status: opts.status ?? "issued",
    codeHash: await sha256Hex(code),
    codeExpiresAt: new Date(now.getTime() + 48 * 3600_000),
    codeAttempts: 0,
    requestedAt: now,
    issuedAt: now,
    emailStatus: opts.emailStatus ?? "",
    emailError: (opts.emailError ?? "").slice(0, 300),
  });
  return { code, requestId };
}

/* Traces the automatic-email outcome on the request row so Admin
   → Users shows exactly what happened (sent / provider refusal /
   not configured / no address / throttled) instead of a silent
   manual-looking request. */
async function traceResetEmail(
  ctx: Ctx,
  requestId: string,
  emailStatus: string,
  emailError: string,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  await db
    .update(schema.passwordResetRequests)
    .set({
      emailStatus,
      emailError: emailError.slice(0, 300),
      emailSentAt: emailStatus === "sent" ? new Date() : null,
    })
    .where(eq(schema.passwordResetRequests.id, requestId));
}

/* Manual one-time-code fallback (Lam, 2027-01-01: "peut être
   actionné manuellement en cas d'échec d'envoi automatisé"): an
   explicit admin / super-admin action, available ONLY when the
   automatic email failed (provider refusal, no provider
   configured, no email address on the account) or no automatic
   attempt is on record (legacy pending request). When the
   automatic send succeeded (status "emailed" / emailStatus
   "sent") or was throttled because a code was already sent,
   manual issuance is refused server-side and the code is never
   shown in Admin. Mirror of client/src/app-features.ts
   manualResetCodeAvailable (drives the button); this copy is the
   authority. */
function manualResetCodeAvailable(request: {
  status: string;
  emailStatus: string;
}): boolean {
  if (request.status === "emailed" || request.emailStatus === "sent")
    return false;
  if (request.emailStatus === "throttled") return false;
  if (
    request.emailStatus === "failed" ||
    request.emailStatus === "not_configured" ||
    request.emailStatus === "no_email"
  )
    return request.status === "pending" || request.status === "issued";
  return (
    request.emailStatus === "" &&
    (request.status === "pending" || request.status === "issued")
  );
}

/* --- Anti-bot arithmetic challenge --- */
async function issueAuthChallenge(ctx: Ctx): Promise<{
  challengeId: string;
  question: string;
}> {
  const db = ctx.db<typeof schema>();
  const now = Date.now();
  // Opportunistic cleanup of expired challenges in one statement.
  const all = await db.select({ id: schema.authChallenges.id, expiresAt: schema.authChallenges.expiresAt }).from(schema.authChallenges);
  const expired = all.filter((c) => c.expiresAt.getTime() < now).map((c) => c.id);
  if (expired.length)
    await db
      .delete(schema.authChallenges)
      .where(inArray(schema.authChallenges.id, expired));
  const rand = (min: number, max: number) =>
    min + Math.floor(Math.random() * (max - min + 1));
  const ops = ["+", "-", "×"] as const;
  const op = ops[rand(0, 2)] ?? "+";
  let a = rand(2, 12);
  let b = rand(2, 9);
  if (op === "-" && b > a) [a, b] = [b, a];
  const answer = op === "+" ? a + b : op === "-" ? a - b : a * b;
  const id = randomHex(16);
  await db.insert(schema.authChallenges).values({
    id,
    answerHash: await sha256Hex(`${id}:${answer}`),
    expiresAt: new Date(now + 10 * 60_000),
    createdAt: new Date(now),
  });
  return { challengeId: id, question: `${a} ${op} ${b} = ?` };
}

async function verifyAuthChallenge(
  ctx: Ctx,
  challengeId: string,
  answer: string,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select()
    .from(schema.authChallenges)
    .where(eq(schema.authChallenges.id, challengeId))
    .limit(1);
  // Single use: consumed whatever the outcome.
  if (row)
    await db
      .delete(schema.authChallenges)
      .where(eq(schema.authChallenges.id, challengeId));
  const given = Number(String(answer).trim());
  const ok =
    row &&
    row.expiresAt.getTime() > Date.now() &&
    Number.isInteger(given) &&
    timingSafeEqual(
      await sha256Hex(`${challengeId}:${given}`),
      row.answerHash,
    );
  if (!ok)
    throw new Error(
      "Anti-bot check failed or expired: answer the new question and try again.",
    );
}

/* --- Lockout (progressive) --- */
function lockoutUpdate(failedAttempts: number): {
  failedAttempts: number;
  lockedUntil: Date | null;
} {
  const attempts = failedAttempts + 1;
  if (attempts < 5) return { failedAttempts: attempts, lockedUntil: null };
  const minutes = Math.min(60, 5 * 2 ** (attempts - 5));
  return {
    failedAttempts: attempts,
    lockedUntil: new Date(Date.now() + minutes * 60_000),
  };
}
function assertNotLocked(lockedUntil: Date | null): void {
  if (lockedUntil && lockedUntil.getTime() > Date.now()) {
    const minutes = Math.max(
      1,
      Math.ceil((lockedUntil.getTime() - Date.now()) / 60_000),
    );
    throw new Error(`AUTH_LOCKED:${minutes}`);
  }
}

/* --- Sessions --- */
async function startSession(
  ctx: Ctx,
  kind: "admin" | "profile",
  profileId?: string,
): Promise<string> {
  const db = ctx.db<typeof schema>();
  const token = randomHex(32);
  const tokenHash = await sha256Hex(token);
  const now = new Date();
  if (kind === "admin") {
    await db
      .update(schema.adminAccount)
      .set({
        sessionTokenHash: tokenHash,
        sessionExpiresAt: new Date(now.getTime() + 30 * 86400_000),
        failedAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
        updatedAt: now,
      })
      .where(eq(schema.adminAccount.id, 1));
  } else if (profileId) {
    await db
      .update(schema.profiles)
      .set({
        sessionTokenHash: tokenHash,
        sessionExpiresAt: new Date(now.getTime() + 90 * 86400_000),
        failedAttempts: 0,
        lockedUntil: null,
        lastLoginAt: now,
        updatedAt: now,
      })
      .where(eq(schema.profiles.id, profileId));
  }
  return token;
}

async function resolveSession(
  ctx: Ctx,
  token: string | undefined,
): Promise<Session | null> {
  if (!token) return null;
  const db = ctx.db<typeof schema>();
  const tokenHash = await sha256Hex(token);
  const [admin] = await db
    .select()
    .from(schema.adminAccount)
    .where(eq(schema.adminAccount.sessionTokenHash, tokenHash))
    .limit(1);
  if (
    admin &&
    admin.sessionExpiresAt &&
    admin.sessionExpiresAt.getTime() > Date.now()
  )
    return { kind: "admin", admin };
  const [profile] = await db
    .select()
    .from(schema.profiles)
    .where(eq(schema.profiles.sessionTokenHash, tokenHash))
    .limit(1);
  if (
    profile &&
    profile.sessionExpiresAt &&
    profile.sessionExpiresAt.getTime() > Date.now()
  )
    return { kind: "profile", profile };
  return null;
}

function sessionStateKey(session: Session): string {
  return session.kind === "admin"
    ? "profile:admin"
    : `profile:${session.profile.id}`;
}
/* Panel access: a signed-in account with admin rights only — the
   preconfigured super-admin once its default password has been
   changed, or a promoted learner profile. Guests, ordinary
   learners and the verified owner without an admin session get
   false, so the Admin tab is neither shown nor reachable. */
function sessionIsAdmin(session: Session | null): boolean {
  if (!session) return false;
  if (session.kind === "admin") return session.admin.isDefault !== 1;
  return session.profile.isAdmin === 1 || session.profile.isSuperAdmin === 1;
}

/* Super-admin (Lam, 2027-01-01): the preconfigured "admin" account
   (permanent rights, once its default password is changed) or a
   profile designated super-admin by a super-admin. Only a
   super-admin designates roles (super-admin / admin / learner)
   or deletes accounts; a plain admin can do neither — enforced
   here on the server, not only hidden in the UI. */
function sessionIsSuperAdmin(session: Session | null): boolean {
  if (!session) return false;
  if (session.kind === "admin") return session.admin.isDefault !== 1;
  return session.profile.isSuperAdmin === 1;
}

function actorIsSuperAdmin(actor: AdminActor): boolean {
  return actor.kind === "admin" || actor.profile.isSuperAdmin === 1;
}

/* The preconfigured super-admin account ("admin"): created
   automatically on first load in every copy (Muse, shared link,
   Cloudflare) with the default password, flagged isDefault until
   Lam changes it — the panel stays closed until then, and a
   default-password sign-in from outside the owner's Muse still
   requires the one-time setup code, so creating the row early
   opens nothing. An existing row is never reset here. */
async function loadAdminAccount(ctx: Ctx): Promise<AdminRow | null> {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select()
    .from(schema.adminAccount)
    .where(eq(schema.adminAccount.id, 1))
    .limit(1);
  return row ?? null;
}

async function ensureAdminAccount(
  ctx: Ctx,
  authorised: boolean,
): Promise<AdminRow | null> {
  const existing = await loadAdminAccount(ctx);
  if (existing) return existing;
  if (!authorised) return null;
  const db = ctx.db<typeof schema>();
  const now = new Date();
  const row: AdminRow = {
    id: 1,
    username: "admin",
    passwordHash: await hashPassword("admin"),
    isDefault: 1,
    email: "",
    sessionTokenHash: "",
    sessionExpiresAt: null,
    failedAttempts: 0,
    lockedUntil: null,
    createdAt: now,
    updatedAt: now,
    lastLoginAt: null,
  };
  await db
    .insert(schema.adminAccount)
    .values(row)
    .onConflictDoNothing();
  return (await loadAdminAccount(ctx)) ?? row;
}

/* --- Super-admin one-time recovery code (Lam, 2027-01-01) ---
   "Comment générer one time recovery code si besoin pour
   superadmin ?" The original setup code was static: permanent,
   reusable, no expiry. It is now FIRST-CONFIGURATION ONLY: valid
   while the default admin password is still active, useless for
   recovery once the password has been changed. Recovery uses a
   generated one-time code instead, from exactly two places:
   1. the verified owner in her Muse (generateAdminRecoveryCode,
      owner-only action, never a public endpoint/button): code
      shown once, only its SHA-256 hash stored in app_settings,
      60-minute expiry, generating a new one invalidates the old;
   2. a Cloudflare Worker secret ADMIN_RECOVERY_CODE (optional
      ADMIN_RECOVERY_CODE_EXPIRES_AT ISO date), injected by
      cloudflare/worker/index.ts: after one successful use its
      hash is recorded as consumed, so the same secret value can
      never be reused — rotate the secret to generate a new code.
   Use: sign in as admin with the default password "admin" plus
   the recovery code; the custom password is reset to the default
   with a forced change, and the code is consumed. */
const ADMIN_RECOVERY_KEY = "admin_recovery_code_v1";
const ADMIN_RECOVERY_CONSUMED_KEY = "admin_recovery_consumed_v1";
const ADMIN_RECOVERY_TTL_MS = 60 * 60_000;

function normalizeRecoveryCode(code: string): string {
  return code.trim().toUpperCase().replace(/[\s-]/g, "");
}

type AdminCodeKind = "static" | "generated" | "env";

async function checkAdminCode(
  ctx: Ctx,
  code: string | undefined,
  allowStatic: boolean,
): Promise<AdminCodeKind | null> {
  if (!code || !code.trim()) return null;
  const hash = await sha256Hex(normalizeRecoveryCode(code));
  const db = ctx.db<typeof schema>();
  const [generated] = await db
    .select()
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, ADMIN_RECOVERY_KEY))
    .limit(1);
  if (generated) {
    const parsed = parseJson<{ hash?: string; expiresAt?: number }>(
      generated.value,
      {},
    );
    if (
      parsed.hash &&
      timingSafeEqual(hash, parsed.hash) &&
      typeof parsed.expiresAt === "number" &&
      parsed.expiresAt > Date.now()
    )
      return "generated";
  }
  const env = (
    globalThis as {
      __MCM_ADMIN_RECOVERY__?: { code?: string; expiresAt?: string };
    }
  ).__MCM_ADMIN_RECOVERY__;
  if (env?.code) {
    const envHash = await sha256Hex(normalizeRecoveryCode(env.code));
    const expiresAt = env.expiresAt ? Date.parse(env.expiresAt) : NaN;
    if (
      timingSafeEqual(hash, envHash) &&
      (Number.isNaN(expiresAt) || expiresAt > Date.now())
    ) {
      const [consumed] = await db
        .select()
        .from(schema.appSettings)
        .where(eq(schema.appSettings.key, ADMIN_RECOVERY_CONSUMED_KEY))
        .limit(1);
      const consumedHash = consumed
        ? parseJson<{ hash?: string }>(consumed.value, {}).hash
        : "";
      if (!consumedHash || !timingSafeEqual(hash, consumedHash))
        return "env";
    }
  }
  if (allowStatic) {
    const staticNormalized = code.trim().toUpperCase().replace(/\s+/g, "");
    if (
      timingSafeEqual(
        await sha256Hex(staticNormalized),
        ADMIN_SETUP_CODE_HASH,
      )
    )
      return "static";
  }
  return null;
}

async function consumeAdminCode(
  ctx: Ctx,
  kind: AdminCodeKind | null,
  code: string | undefined,
): Promise<void> {
  if (!kind || kind === "static" || !code) return;
  const db = ctx.db<typeof schema>();
  if (kind === "generated") {
    await db
      .delete(schema.appSettings)
      .where(eq(schema.appSettings.key, ADMIN_RECOVERY_KEY));
    return;
  }
  const values = {
    key: ADMIN_RECOVERY_CONSUMED_KEY,
    value: JSON.stringify({
      hash: await sha256Hex(normalizeRecoveryCode(code)),
      consumedAt: Date.now(),
    }),
    updatedAt: new Date(),
  };
  await db
    .insert(schema.appSettings)
    .values(values)
    .onConflictDoUpdate({ target: schema.appSettings.key, set: values });
}

type AdminActor =
  | { kind: "admin" }
  | { kind: "profile"; profile: ProfileRow };

/* Every admin action goes through this gate: only a signed-in
   account with admin rights (super-admin with a changed password,
   or promoted profile). The verified owner alone no longer opens
   the panel — she signs in as the super-admin like on Cloudflare. */
async function requireAdmin(
  ctx: Ctx,
  authToken?: string,
): Promise<AdminActor> {
  const session = await resolveSession(ctx, authToken);
  if (session?.kind === "admin") {
    if (session.admin.isDefault === 1)
      throw new Error(
        "Change the default admin password first (Profile tab), then the admin interface opens.",
      );
    return { kind: "admin" };
  }
  if (
    session?.kind === "profile" &&
    (session.profile.isAdmin === 1 || session.profile.isSuperAdmin === 1)
  )
    return { kind: "profile", profile: session.profile };
  throw new Error(
    "Admin only: sign in with an account that has admin rights (Profile tab).",
  );
}

/* Super-admin gate for role designation and account deletion
   (Lam, 2027-01-01): a plain admin is refused here even if a
   stale or crafted client sends the action. */
async function requireSuperAdmin(
  ctx: Ctx,
  authToken?: string,
): Promise<AdminActor> {
  const actor = await requireAdmin(ctx, authToken);
  if (!actorIsSuperAdmin(actor))
    throw new Error(
      "Super-admin only: a plain admin cannot delete accounts or change roles.",
    );
  return actor;
}

/* Learner lookup by sign-in identifier: username, or email when
 * the identifier contains "@" (usernames never do). Both are
 * case-insensitive; email goes through the hashed email_key. */
async function findProfileByIdentifier(
  ctx: Ctx,
  identifier: string,
): Promise<ProfileRow | undefined> {
  const db = ctx.db<typeof schema>();
  const trimmed = identifier.trim();
  const [profile] = trimmed.includes("@")
    ? await db
        .select()
        .from(schema.profiles)
        .where(
          eq(schema.profiles.emailKey, await sha256Hex(normalizeEmail(trimmed))),
        )
        .limit(1)
    : await db
        .select()
        .from(schema.profiles)
        .where(eq(schema.profiles.usernameKey, usernameKeyOf(trimmed)))
        .limit(1);
  return profile;
}

async function requireSession(
  ctx: Ctx,
  authToken: string | undefined,
): Promise<Session> {
  const session = await resolveSession(ctx, authToken);
  if (!session)
    throw new Error("AUTH_SESSION_EXPIRED");
  return session;
}

/* ================= Asynchronous duels (restored) =================
   A signed-in learner — or the admin account, a full participant
   with the special id "admin" — challenges another account. Both
   players answer the same 10 vocabulary questions generated from
   the duel's shared seed, whenever they like: explicitly not a
   live simultaneous game. Higher score wins; on a tie the faster
   time wins. Only usernames and avatars are exposed to the other
   player, never personal information. */
type DuelRow = typeof schema.duels.$inferSelect;

const duelPlayerSchema = z.object({
  id: z.string(),
  username: z.string(),
  avatar: z.number(),
  isAdmin: z.boolean(),
  // Badges shown with the opponent / friend (Lam, 2027-01-01).
  gender: z.string(),
  nationality: z.string(),
});
type DuelPlayer = z.infer<typeof duelPlayerSchema>;

const duelSchema = z.object({
  id: z.string(),
  seed: z.number(),
  status: z.string(),
  challenger: duelPlayerSchema,
  opponent: duelPlayerSchema,
  challengerScore: z.number().nullable(),
  challengerTimeMs: z.number().nullable(),
  opponentScore: z.number().nullable(),
  opponentTimeMs: z.number().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
type DuelView = z.infer<typeof duelSchema>;

const duelStatsSchema = z.object({
  played: z.number(),
  wins: z.number(),
  losses: z.number(),
  draws: z.number(),
  pending: z.number(),
});

function duelParticipantId(session: Session): string {
  return session.kind === "admin" ? "admin" : session.profile.id;
}

async function requireDuelSession(
  ctx: Ctx,
  authToken: string | undefined,
): Promise<Session> {
  const session = await requireSession(ctx, authToken);
  if (session.kind === "admin" && session.admin.isDefault === 1)
    throw new Error(
      "Change the default admin password first (Profile tab), then duels open.",
    );
  return session;
}

/* Every account, for resolving names/avatars in existing duels
   (including old duels against the admin account). The opponent
   pool itself is eligibleOpponents() below: learner accounts
   without admin rights only. */
async function duelPlayers(ctx: Ctx): Promise<DuelPlayer[]> {
  const db = ctx.db<typeof schema>();
  const [profiles, admin] = await Promise.all([
    db.select().from(schema.profiles),
    loadAdminAccount(ctx),
  ]);
  const players: DuelPlayer[] = await Promise.all(
    profiles
      .slice()
      .sort((a, b) => a.username.localeCompare(b.username))
      .map(async (p) => ({
        id: p.id,
        username: p.username,
        avatar: p.avatar,
        isAdmin: p.isAdmin === 1 || p.isSuperAdmin === 1,
        gender: await decryptField(ctx, p.gender),
        nationality: await decryptField(ctx, p.nationality),
      })),
  );
  if (admin) {
    players.unshift({
      id: "admin",
      username: "admin",
      avatar: await adminAvatar(ctx),
      isAdmin: true,
      gender: "",
      nationality: "",
    });
  }
  return players;
}

/* Opponents that may be proposed / drawn / challenged: learner
   accounts without admin rights, never the admin account, never
   oneself. */
function eligibleOpponents(
  players: DuelPlayer[],
  me: string,
): DuelPlayer[] {
  return players.filter((p) => !p.isAdmin && p.id !== "admin" && p.id !== me);
}

function sessionIsAdminAccount(session: Session): boolean {
  return (
    session.kind === "admin" ||
    (session.kind === "profile" &&
      (session.profile.isAdmin === 1 || session.profile.isSuperAdmin === 1))
  );
}

/* Random default opponent, drawn server-side (Lam, 2027-01-01):
   prefer learners without an unfinished duel against me; the
   excluded id (reroll) is avoided when someone else is available. */
async function randomOpponentFor(
  ctx: Ctx,
  me: string,
  excludeId?: string,
): Promise<DuelPlayer | null> {
  const db = ctx.db<typeof schema>();
  const [players, mine] = await Promise.all([
    duelPlayers(ctx),
    db
      .select()
      .from(schema.duels)
      .where(
        or(
          eq(schema.duels.challengerId, me),
          eq(schema.duels.opponentId, me),
        ),
      )
      .orderBy(desc(schema.duels.createdAt))
      .limit(500),
  ]);
  const busy = new Set(
    mine
      .filter(
        (d) =>
          d.status === "open" &&
          (d.challengerScore === null || d.opponentScore === null),
      )
      .map((d) => (d.challengerId === me ? d.opponentId : d.challengerId)),
  );
  const eligible = eligibleOpponents(players, me);
  const pools = [
    eligible.filter((p) => !busy.has(p.id) && p.id !== excludeId),
    eligible.filter((p) => p.id !== excludeId),
    eligible.filter((p) => !busy.has(p.id)),
    eligible,
  ];
  for (const pool of pools) {
    if (pool.length) {
      const bytes = new Uint8Array(4);
      globalThis.crypto.getRandomValues(bytes);
      const n =
        ((bytes[0] ?? 0) << 24) |
        ((bytes[1] ?? 0) << 16) |
        ((bytes[2] ?? 0) << 8) |
        (bytes[3] ?? 0);
      return pool[Math.abs(n) % pool.length] ?? null;
    }
  }
  return null;
}

/* --- Friends --- */
const friendSchema = z.object({
  friendshipId: z.string(),
  id: z.string(),
  username: z.string(),
  avatar: z.number(),
  gender: z.string(),
  nationality: z.string(),
  status: z.string(),
  createdAt: z.string(),
});
type FriendView = z.infer<typeof friendSchema>;

async function friendListsFor(
  ctx: Ctx,
  me: string,
): Promise<{
  friends: FriendView[];
  incoming: FriendView[];
  outgoing: FriendView[];
}> {
  const db = ctx.db<typeof schema>();
  const [rows, players] = await Promise.all([
    db
      .select()
      .from(schema.friendships)
      .where(
        or(
          eq(schema.friendships.requesterId, me),
          eq(schema.friendships.addresseeId, me),
        ),
      )
      .orderBy(desc(schema.friendships.createdAt))
      .limit(500),
    duelPlayers(ctx),
  ]);
  const byId = new Map(players.map((p) => [p.id, p]));
  const view = (row: typeof schema.friendships.$inferSelect): FriendView => {
    const otherId = row.requesterId === me ? row.addresseeId : row.requesterId;
    const other = byId.get(otherId);
    return {
      friendshipId: row.id,
      id: otherId,
      username: other?.username ?? "Former learner",
      avatar: other?.avatar ?? -1,
      gender: other?.gender ?? "",
      nationality: other?.nationality ?? "",
      status: row.status,
      createdAt: row.createdAt.toISOString(),
    };
  };
  const visible = rows.filter((r) => {
    const otherId = r.requesterId === me ? r.addresseeId : r.requesterId;
    const other = byId.get(otherId);
    return other && !other.isAdmin && otherId !== "admin";
  });
  return {
    friends: visible.filter((r) => r.status === "accepted").map(view),
    incoming: visible
      .filter((r) => r.status === "pending" && r.addresseeId === me)
      .map(view),
    outgoing: visible
      .filter((r) => r.status === "pending" && r.requesterId === me)
      .map(view),
  };
}

function duelPlayerOrFallback(
  players: Map<string, DuelPlayer>,
  id: string,
): DuelPlayer {
  return (
    players.get(id) ?? {
      id,
      username: id === "admin" ? "admin" : "Former learner",
      avatar: -1,
      isAdmin: id === "admin",
      gender: "",
      nationality: "",
    }
  );
}

function duelView(
  row: DuelRow,
  players: Map<string, DuelPlayer>,
): DuelView {
  return {
    id: row.id,
    seed: row.seed,
    status: row.status,
    challenger: duelPlayerOrFallback(players, row.challengerId),
    opponent: duelPlayerOrFallback(players, row.opponentId),
    challengerScore: row.challengerScore,
    challengerTimeMs: row.challengerTimeMs,
    opponentScore: row.opponentScore,
    opponentTimeMs: row.opponentTimeMs,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function duelOutcomeFor(
  row: DuelRow,
  me: string,
): "win" | "loss" | "draw" | null {
  if (
    row.status !== "open" ||
    row.challengerScore === null ||
    row.opponentScore === null ||
    row.challengerTimeMs === null ||
    row.opponentTimeMs === null
  )
    return null;
  let winner: string | null = null;
  if (row.challengerScore !== row.opponentScore)
    winner =
      row.challengerScore > row.opponentScore
        ? row.challengerId
        : row.opponentId;
  else if (row.challengerTimeMs !== row.opponentTimeMs)
    winner =
      row.challengerTimeMs < row.opponentTimeMs
        ? row.challengerId
        : row.opponentId;
  if (!winner) return "draw";
  return winner === me ? "win" : "loss";
}

async function loadDuelsFor(
  ctx: Ctx,
  me: string,
): Promise<{ duels: DuelView[]; stats: z.infer<typeof duelStatsSchema> }> {
  const db = ctx.db<typeof schema>();
  const [rows, players] = await Promise.all([
    db
      .select()
      .from(schema.duels)
      .where(
        or(
          eq(schema.duels.challengerId, me),
          eq(schema.duels.opponentId, me),
        ),
      )
      .orderBy(desc(schema.duels.createdAt))
      .limit(500),
    duelPlayers(ctx),
  ]);
  const byId = new Map(players.map((p) => [p.id, p]));
  const stats = { played: 0, wins: 0, losses: 0, draws: 0, pending: 0 };
  for (const row of rows) {
    const outcome = duelOutcomeFor(row, me);
    if (outcome) {
      stats.played++;
      if (outcome === "win") stats.wins++;
      else if (outcome === "loss") stats.losses++;
      else stats.draws++;
    } else if (row.status === "open") stats.pending++;
  }
  return { duels: rows.map((row) => duelView(row, byId)), stats };
}

/* ================= Generated voices (Microsoft / AWS) =================
   Generated voices use a provider configuration already stored
   server-side, if any; the app never asks anyone to type provider
   settings. Without a configured provider the client falls back to the
   best Cantonese voice on the device. Synthesized lines are cached
   as blobs so each line is synthesized only once. */
interface VoiceSettings {
  provider: "none" | "microsoft" | "aws";
  region: string;
  azureKey: string;
  awsAccessKeyId: string;
  awsSecretAccessKey: string;
  femaleVoice: string;
  maleVoice: string;
}

async function loadVoiceSettings(ctx: Ctx): Promise<VoiceSettings> {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select()
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, "voice"))
    .limit(1);
  const empty: VoiceSettings = {
    provider: "none",
    region: "",
    azureKey: "",
    awsAccessKeyId: "",
    awsSecretAccessKey: "",
    femaleVoice: "",
    maleVoice: "",
  };
  if (!row) return empty;
  const parsed = parseJson<Partial<VoiceSettings>>(row.value, {});
  return { ...empty, ...parsed };
}

function voiceConfigured(s: VoiceSettings): boolean {
  if (s.provider === "microsoft") return Boolean(s.region && s.azureKey);
  if (s.provider === "aws") return Boolean(s.region && s.awsAccessKeyId && s.awsSecretAccessKey);
  return false;
}

function voiceStatus(s: VoiceSettings) {
  const configured = voiceConfigured(s);
  return {
    configured,
    provider: configured ? s.provider : ("none" as const),
    femaleVoice: configured ? s.femaleVoice : "",
    maleVoice: configured ? s.maleVoice : "",
  };
}

const voiceStatusSchema = z.object({
  configured: z.boolean(),
  provider: z.enum(["none", "microsoft", "aws"]),
  femaleVoice: z.string(),
  maleVoice: z.string(),
});

/* ================= Song lyrics (admin-managed) =================
   Lyrics module rebuilt from scratch: the administrator alone adds,
   edits or deletes the lyrics of each Cantopop playlist song (keyed
   by YouTube video id, stored in song_lyrics). Learners only see
   them displayed in the music panel — characters, jyutping with
   superscript tone numbers, translation, teacher's notes and key
   vocabulary. The annotation is NOT generated by AI (Lam,
   2026-12-31: "la version IA ne fonctionne pas toujours"): when the
   admin saves, the app computes it with its preloaded offline
   jyutping-transcription and translation modules (EN / FR / 中文)
   and sends it with the text; it is stored per language with the
   entry in the same write. Display never generates anything — the
   client fills any gap (older or restored entries) from the same
   offline modules. */
type LyricsAnnotation = {
  lines: {
    chars: string;
    jyut: string;
    translation: string;
    note: string;
    confidence?: number;
    lowConfidence?: boolean;
    /* Real path that produced the translation, traced per line:
       TRANSLATION_MEMORY / PHRASE_TABLE / IMPROVED_RULES /
       FALLBACK_DICT / LOW_CONFIDENCE / NMT (only from a model
       that really ran) / MANUAL (admin edit). */
    path?: "TRANSLATION_MEMORY" | "PHRASE_TABLE" | "IMPROVED_RULES" | "FALLBACK_DICT" | "LOW_CONFIDENCE" | "NMT" | "MANUAL";
    /* Provenance (Lam, N.5): model when NMT really ran, elapsed
       time and downloaded bytes for the line. */
    model?: string;
    elapsedMs?: number;
    downloadedBytes?: number;
    noteRegion?: "" | "canton" | "hk" | "both";
    edited?: boolean;
  }[];
  vocab: {
    chars: string;
    jyut: string;
    meaning: string;
    region?: "" | "canton" | "hk" | "both";
  }[];
};

/* Teacher's-note rule (Lam, 2026-12-30): whenever a teacher's note
   mentions Chinese characters, their jyutping pronunciation follows
   immediately in parentheses — in lesson sentence notes, lyrics
   notes and the Cantonese tools alike. Cached notes written before
   this rule that mention characters without jyutping are treated as
   stale and regenerated (English/French only: a note written in
   Chinese is prose, so the check cannot tell mentions from text). */
const TEACHER_NOTE_JYUTPING_RULE =
  `Whenever the note mentions Chinese characters, always write their Cantonese jyutping pronunciation ` +
  `(tone numbers as superscripts ¹²³⁴⁵⁶) immediately after them in parentheses, e.g. 啦 (laa¹) or 唔該 (m⁴ goi¹) — ` +
  `never mention characters without their jyutping, even when the same characters were already mentioned. `;

// Tone digits the model may still return as plain digits after a
// jyutping syllable become superscripts (lowercase syllables only,
// so labels like A1 in a note are left alone).
function superscriptNoteTones(text: string): string {
  return text.replace(
    /([a-z])([1-6])(?![0-9])/g,
    (_m, letter: string, tone: string) =>
      letter + "¹²³⁴⁵⁶"[Number(tone) - 1],
  );
}

// True when a note mentions Chinese characters that are not followed
// by their jyutping (in parentheses, or right after the characters).
function noteNeedsJyutping(note: string): boolean {
  if (!note) return false;
  const charsRe = /[\u3400-\u9fff]+(?:…[\u3400-\u9fff]+)*/g;
  let match: RegExpExecArray | null;
  while ((match = charsRe.exec(note)) !== null) {
    const rest = note.slice(match.index + match[0].length);
    if (/^\s*[？?。！!…]*\s*[（(][^）)]*[¹²³⁴⁵⁶]/.test(rest)) continue;
    if (/^\s+[a-z]+[¹²³⁴⁵⁶]/.test(rest)) continue;
    return true;
  }
  return false;
}

function lyricsAnnotationComplete(
  annotation: LyricsAnnotation | undefined | null,
): boolean {
  if (!annotation?.lines?.length) return false;
  const ok = annotation.lines.filter(
    (line) => line.jyut && line.translation,
  ).length;
  return ok >= annotation.lines.length / 2;
}
// Shape of one language's offline lyrics annotation, as sent by the
// app at save time (bounded like the lyrics text itself).
const lyricsAnnotationSchema = z.object({
  lines: z
    .array(
      z.object({
        chars: z.string().max(1000),
        jyut: z.string().max(2000),
        translation: z.string().max(2000),
        note: z.string().max(1000),
        confidence: z.number().min(0).max(1).optional(),
        lowConfidence: z.boolean().optional(),
        path: z.enum(["TRANSLATION_MEMORY", "PHRASE_TABLE", "IMPROVED_RULES", "FALLBACK_DICT", "LOW_CONFIDENCE", "NMT", "MANUAL"]).optional(),
        model: z.string().max(200).optional(),
        elapsedMs: z.number().min(0).max(600000).optional(),
        downloadedBytes: z.number().min(0).max(2000000000).optional(),
        noteRegion: z.enum(["", "canton", "hk", "both"]).optional(),
        edited: z.boolean().optional(),
      }),
    )
    .max(120),
  vocab: z
    .array(
      z.object({
        chars: z.string().max(100),
        jyut: z.string().max(200),
        meaning: z.string().max(500),
        region: z.enum(["", "canton", "hk", "both"]).optional(),
      }),
    )
    .max(24),
});

/* Stored annotations may predate fields added later (note, path,
   noteRegion, edited...) or come from a restored backup with values
   outside today's bounds. Returning them raw made the response fail
   its own schema, so the lyrics editor silently opened empty even
   though lyrics exist (Lam, 2026-12-31). Sanitize on the way out:
   coerce/default/clamp every field instead of failing the read. */
function sanitizeLyricsAnnotation(
  raw: unknown,
): LyricsAnnotation | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const ann = raw as { lines?: unknown; vocab?: unknown };
  const str = (v: unknown, max: number) =>
    (typeof v === "string" ? v : v == null ? "" : String(v)).slice(0, max);
  const num = (v: unknown, min: number, max: number) =>
    typeof v === "number" && Number.isFinite(v)
      ? Math.min(max, Math.max(min, v))
      : undefined;
  const paths = [
    "TRANSLATION_MEMORY", "PHRASE_TABLE", "IMPROVED_RULES",
    "FALLBACK_DICT", "LOW_CONFIDENCE", "NMT", "MANUAL",
  ] as const;
  const regions = ["", "canton", "hk", "both"] as const;
  const lines = (Array.isArray(ann.lines) ? ann.lines : [])
    .slice(0, 120)
    .map((entry) => {
      const l = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
      return {
        chars: str(l.chars, 1000),
        jyut: str(l.jyut, 2000),
        translation: str(l.translation, 2000),
        note: str(l.note, 1000),
        confidence: num(l.confidence, 0, 1),
        lowConfidence: typeof l.lowConfidence === "boolean" ? l.lowConfidence : undefined,
        path: paths.includes(l.path as (typeof paths)[number])
          ? (l.path as (typeof paths)[number])
          : undefined,
        model: typeof l.model === "string" ? l.model.slice(0, 200) : undefined,
        elapsedMs: num(l.elapsedMs, 0, 600000),
        downloadedBytes: num(l.downloadedBytes, 0, 2000000000),
        noteRegion: regions.includes(l.noteRegion as (typeof regions)[number])
          ? (l.noteRegion as (typeof regions)[number])
          : undefined,
        edited: typeof l.edited === "boolean" ? l.edited : undefined,
      };
    })
    .filter((l) => l.chars.trim());
  const vocab = (Array.isArray(ann.vocab) ? ann.vocab : [])
    .slice(0, 24)
    .map((entry) => {
      const v = (entry && typeof entry === "object" ? entry : {}) as Record<string, unknown>;
      return {
        chars: str(v.chars, 100),
        jyut: str(v.jyut, 200),
        meaning: str(v.meaning, 500),
        region: regions.includes(v.region as (typeof regions)[number])
          ? (v.region as (typeof regions)[number])
          : undefined,
      };
    })
    .filter((v) => v.chars.trim());
  if (!lines.length && !vocab.length) return undefined;
  return { lines, vocab };
}

/* ================= Offline packages & regional teacher notes =================
   Admin → Packages shows every installed language package/module
   (course data, to-jyutping, cc-cedict, expression table, improved
   offline translation pipeline, post-processing, word-by-word
   fallback, Canton/Hong Kong teacher notes) and lets the admin
   enable/disable and tune each one. Settings are global (they
   describe the app, not a learner) and stored in app_settings;
   every client receives them at startup and on the catalogue-sync
   poll, so a change applies everywhere without a reload. The
   translation memory (course corpus) is consulted first; the
   OPUS-MT pivot models download click-only into the browser
   cache on the admin's device and stay disabled by default until
   evaluation proves them. Cultural
   notes for Canton (Guangzhou) / Hong Kong added by the admin live
   beside the built-in ones, optionally attached to one lesson. */
const moduleSettingsSchema = z.object({
  course: z.object({ enabled: z.boolean() }),
  toJyutping: z.object({ enabled: z.boolean(), literaryFirst: z.boolean() }),
  ccCedict: z.object({
    enabled: z.boolean(),
    maxWordLength: z.number().int().min(2).max(8),
    filterProperNouns: z.boolean(),
  }),
  expressions: z.object({ enabled: z.boolean() }),
  improved: z.object({
    enabled: z.boolean(),
    lowConfidenceThreshold: z.number().int().min(10).max(95),
    showLowConfidence: z.boolean(),
  }),
  postProcessing: z.object({ enabled: z.boolean() }),
  fallback: z.object({ enabled: z.boolean() }),
  teacherRegion: z.object({ enabled: z.boolean() }),
  translationMemory: z.object({ enabled: z.boolean() })
    .default({ enabled: true }),
  nmt: z.object({
    enabled: z.boolean(),
    timeoutMs: z.number().int().min(1000).max(60000),
    confidenceThreshold: z.number().min(-6).max(0),
    backend: z.enum(["auto", "webgpu", "wasm"]).default("auto"),
    yueZhRepo: z.string().max(120),
  }).default({ enabled: false, timeoutMs: 10000, confidenceThreshold: -1.2, backend: "auto", yueZhRepo: "" }),
});
type ModuleSettings = z.infer<typeof moduleSettingsSchema>;
const DEFAULT_MODULE_SETTINGS: ModuleSettings = {
  course: { enabled: true },
  toJyutping: { enabled: true, literaryFirst: true },
  ccCedict: { enabled: true, maxWordLength: 6, filterProperNouns: true },
  expressions: { enabled: true },
  improved: { enabled: true, lowConfidenceThreshold: 55, showLowConfidence: true },
  postProcessing: { enabled: true },
  fallback: { enabled: true },
  teacherRegion: { enabled: true },
  translationMemory: { enabled: true },
  nmt: { enabled: false, timeoutMs: 10000, confidenceThreshold: -1.2, backend: "auto", yueZhRepo: "" },
};
function normalizeModuleSettings(raw: unknown): ModuleSettings {
  const parsed = moduleSettingsSchema.safeParse(raw);
  if (parsed.success) return parsed.data;
  const r = (raw && typeof raw === "object" ? raw : {}) as Record<string, any>;
  const sec = (key: string) =>
    (r[key] && typeof r[key] === "object" ? r[key] : {}) as Record<string, any>;
  const boolOr = (value: unknown, fallback: boolean) =>
    typeof value === "boolean" ? value : fallback;
  /* null / "" must not become 0: an unset NMT confidence
     threshold falls back to the -1.2 default, an explicitly
     saved value (e.g. -1.5) is preserved. */
  const numOr = (value: unknown, fallback: number): number => {
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() !== "") {
      const n = Number(value);
      if (Number.isFinite(n)) return n;
    }
    return fallback;
  };
  const d = DEFAULT_MODULE_SETTINGS;
  const threshold = Number(sec("improved").lowConfidenceThreshold);
  const maxLen = Number(sec("ccCedict").maxWordLength);
  return {
    course: { enabled: boolOr(sec("course").enabled, d.course.enabled) },
    toJyutping: {
      enabled: boolOr(sec("toJyutping").enabled, d.toJyutping.enabled),
      literaryFirst: boolOr(sec("toJyutping").literaryFirst, d.toJyutping.literaryFirst),
    },
    ccCedict: {
      enabled: boolOr(sec("ccCedict").enabled, d.ccCedict.enabled),
      maxWordLength: Number.isFinite(maxLen)
        ? Math.min(8, Math.max(2, Math.round(maxLen)))
        : d.ccCedict.maxWordLength,
      filterProperNouns: boolOr(sec("ccCedict").filterProperNouns, d.ccCedict.filterProperNouns),
    },
    expressions: { enabled: boolOr(sec("expressions").enabled, d.expressions.enabled) },
    improved: {
      enabled: boolOr(sec("improved").enabled, d.improved.enabled),
      lowConfidenceThreshold: Number.isFinite(threshold)
        ? Math.min(95, Math.max(10, Math.round(threshold)))
        : d.improved.lowConfidenceThreshold,
      showLowConfidence: boolOr(sec("improved").showLowConfidence, d.improved.showLowConfidence),
    },
    postProcessing: { enabled: boolOr(sec("postProcessing").enabled, d.postProcessing.enabled) },
    fallback: { enabled: boolOr(sec("fallback").enabled, d.fallback.enabled) },
    teacherRegion: { enabled: boolOr(sec("teacherRegion").enabled, d.teacherRegion.enabled) },
    translationMemory: { enabled: boolOr(sec("translationMemory").enabled, d.translationMemory.enabled) },
    nmt: {
      enabled: boolOr(sec("nmt").enabled, d.nmt.enabled),
      timeoutMs: Math.min(60000, Math.max(1000,
        Math.round(numOr(sec("nmt").timeoutMs, d.nmt.timeoutMs)))),
      confidenceThreshold: Math.min(0, Math.max(-6,
        numOr(sec("nmt").confidenceThreshold, d.nmt.confidenceThreshold))),
      backend: (["auto", "webgpu", "wasm"].includes(sec("nmt").backend)
        ? sec("nmt").backend
        : d.nmt.backend) as ModuleSettings["nmt"]["backend"],
      yueZhRepo: typeof sec("nmt").yueZhRepo === "string"
        ? sec("nmt").yueZhRepo.slice(0, 120)
        : d.nmt.yueZhRepo,
    },
  };
}
async function loadModuleSettings(ctx: Ctx): Promise<ModuleSettings> {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select()
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, "offline_modules"))
    .limit(1);
  if (!row) return DEFAULT_MODULE_SETTINGS;
  return normalizeModuleSettings(parseJson<unknown>(row.value, {}));
}
async function saveModuleSettings(ctx: Ctx, settings: ModuleSettings): Promise<void> {
  const db = ctx.db<typeof schema>();
  const values = {
    key: "offline_modules",
    value: JSON.stringify(normalizeModuleSettings(settings)),
    updatedAt: new Date(),
  };
  await db
    .insert(schema.appSettings)
    .values(values)
    .onConflictDoUpdate({ target: schema.appSettings.key, set: values });
}

const culturalNoteSchema = z.object({
  id: z.string().min(1).max(64),
  region: z.enum(["canton", "hk", "both"]),
  lesson: z.number().int().min(-1).max(200),
  lang: z.enum(["en", "fr", "zh"]),
  title: z.string().max(200),
  text: z.string().min(1).max(2000),
  createdAt: z.number().min(0),
});
type CulturalNote = z.infer<typeof culturalNoteSchema>;
async function loadCulturalNotes(ctx: Ctx): Promise<CulturalNote[]> {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select()
    .from(schema.appSettings)
    .where(eq(schema.appSettings.key, "teacher_region_notes"))
    .limit(1);
  if (!row) return [];
  const parsed = parseJson<unknown>(row.value, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .map((note) => culturalNoteSchema.safeParse(note))
    .filter((r): r is { success: true; data: CulturalNote } => r.success)
    .map((r) => r.data)
    .slice(0, 200);
}
async function saveCulturalNotes(ctx: Ctx, notes: CulturalNote[]): Promise<void> {
  const db = ctx.db<typeof schema>();
  const values = {
    key: "teacher_region_notes",
    value: JSON.stringify(notes.slice(0, 200)),
    updatedAt: new Date(),
  };
  await db
    .insert(schema.appSettings)
    .values(values)
    .onConflictDoUpdate({ target: schema.appSettings.key, set: values });
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

async function hmacSha256(key: ArrayBuffer | Uint8Array, data: string): Promise<ArrayBuffer> {
  const cryptoKey = await globalThis.crypto.subtle.importKey(
    "raw",
    key as ArrayBuffer,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return globalThis.crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(data));
}

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/* Pick the cloud voice for a character. Microsoft has two feminine
   Cantonese voices, so a second feminine character gets HiuGaai;
   further variants and the single masculine WanLung are told apart by
   SSML pitch. AWS Polly's only Cantonese voice is feminine Hiujin, so
   masculine characters use it too and the client lowers the pitch. */
function cloudVoiceFor(
  s: VoiceSettings,
  gender: "f" | "m" | "",
  variant: number,
): { voice: string; pitchPercent: number } {
  if (gender === "m") {
    const pitches = [0, -10, 8];
    return { voice: s.maleVoice, pitchPercent: pitches[variant % pitches.length] ?? 0 };
  }
  if (
    gender === "f" &&
    s.provider === "microsoft" &&
    variant % 3 === 1 &&
    s.femaleVoice === "zh-HK-HiuMaanNeural"
  ) {
    return { voice: "zh-HK-HiuGaaiNeural", pitchPercent: 0 };
  }
  const pitches = gender === "f" ? [0, 0, 10] : [0, -6, 6];
  return { voice: s.femaleVoice, pitchPercent: pitches[variant % pitches.length] ?? 0 };
}

async function synthesizeMicrosoft(
  s: VoiceSettings,
  voice: string,
  pitchPercent: number,
  text: string,
): Promise<ArrayBuffer> {
  const pitch = pitchPercent === 0 ? "" : ` pitch="${pitchPercent > 0 ? "+" : ""}${pitchPercent}%"`;
  const inner = escapeXml(text);
  const ssml =
    `<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" xml:lang="zh-HK">` +
    `<voice name="${escapeXml(voice)}"><prosody${pitch}>${inner}</prosody></voice></speak>`;
  const res = await fetch(
    `https://${s.region}.tts.speech.microsoft.com/cognitiveservices/v1`,
    {
      method: "POST",
      headers: {
        "Ocp-Apim-Subscription-Key": s.azureKey,
        "Content-Type": "application/ssml+xml",
        "X-Microsoft-OutputFormat": "audio-24khz-96kbitrate-mono-mp3",
        "User-Agent": "MyCantoneseMaterials",
      },
      body: ssml,
    },
  );
  if (!res.ok) throw new Error(`Microsoft Speech error ${res.status}`);
  return res.arrayBuffer();
}

async function synthesizeAws(
  s: VoiceSettings,
  voice: string,
  text: string,
): Promise<ArrayBuffer> {
  const host = `polly.${s.region}.amazonaws.com`;
  const body = JSON.stringify({
    Engine: "neural",
    LanguageCode: "yue-CN",
    OutputFormat: "mp3",
    SampleRate: "24000",
    Text: text,
    TextType: "text",
    VoiceId: voice,
  });
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = await sha256Hex(body);
  const canonicalRequest = [
    "POST",
    "/v1/speech",
    "",
    `content-type:application/json\nhost:${host}\nx-amz-date:${amzDate}\n`,
    "content-type;host;x-amz-date",
    payloadHash,
  ].join("\n");
  const scope = `${dateStamp}/${s.region}/polly/aws4_request`;
  const stringToSign = [
    "AWS4-HMAC-SHA256",
    amzDate,
    scope,
    await sha256Hex(canonicalRequest),
  ].join("\n");
  let key: ArrayBuffer | Uint8Array = new TextEncoder().encode(`AWS4${s.awsSecretAccessKey}`);
  key = await hmacSha256(key, dateStamp);
  key = await hmacSha256(key, s.region);
  key = await hmacSha256(key, "polly");
  key = await hmacSha256(key, "aws4_request");
  const signature = toHex(await hmacSha256(key, stringToSign));
  const res = await fetch(`https://${host}/v1/speech`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-Amz-Date": amzDate,
      Authorization:
        `AWS4-HMAC-SHA256 Credential=${s.awsAccessKeyId}/${scope}, ` +
        `SignedHeaders=content-type;host;x-amz-date, Signature=${signature}`,
    },
    body,
  });
  if (!res.ok) throw new Error(`Amazon Polly error ${res.status}`);
  return res.arrayBuffer();
}

async function loadState(
  ctx: Ctx,
  key: string,
): Promise<{ state: z.infer<typeof stateSchema>; saved: boolean }> {
  const db = ctx.db<typeof schema>();
  const [row] = await db
    .select()
    .from(schema.learnerState)
    .where(eq(schema.learnerState.viewerKey, key))
    .limit(1);
  if (!row) return { state: DEFAULT_STATE, saved: false };
  return { state: parseStateRow(row), saved: true };
}

function parseStateRow(row: {
  lang: string; xp: number; progressJson: string; lessonPrefsJson: string;
  gameResultsJson: string; srsJson: string | null; learningJson: string | null;
}): z.infer<typeof stateSchema> {
  const candidate = {
    lang: row.lang,
    xp: row.xp,
    progress: parseJson(row.progressJson, DEFAULT_STATE.progress),
    lessonPrefs: parseJson(row.lessonPrefsJson, DEFAULT_STATE.lessonPrefs),
    gameResults: parseJson(row.gameResultsJson, DEFAULT_STATE.gameResults),
    srs: parseJson(row.srsJson ?? "{}", DEFAULT_STATE.srs),
    learning: parseJson(row.learningJson ?? "{}", DEFAULT_STATE.learning),
  };
  const parsed = stateSchema.safeParse(candidate);
  return parsed.success ? parsed.data : DEFAULT_STATE;
}

async function storeState(
  ctx: Ctx,
  key: string,
  state: z.infer<typeof stateSchema>,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const values = {
    viewerKey: key,
    lang: state.lang,
    xp: state.xp,
    progressJson: JSON.stringify(state.progress),
    lessonPrefsJson: JSON.stringify(state.lessonPrefs),
    gameResultsJson: JSON.stringify(state.gameResults),
    srsJson: JSON.stringify(state.srs ?? {}),
    learningJson: JSON.stringify(state.learning ?? { marked: {}, lists: [] }),
    updatedAt: new Date(),
  };
  await db
    .insert(schema.learnerState)
    .values(values)
    .onConflictDoUpdate({ target: schema.learnerState.viewerKey, set: values });
}


/* ================= Catalogue (books / volumes / lessons) ================= */
const lessonBodySchema = z.array(z.array(z.unknown()).min(1).max(4)).max(80);

function validateLessonBody(body: unknown[][]): void {
  if (JSON.stringify(body).length > 200_000) throw new Error("Lesson content is too large.");
  for (const block of body) {
    const kind = block[0];
    if (kind === "h") {
      if (typeof block[1] !== "string") throw new Error('Heading block must be ["h", "title"].');
    } else if (kind === "n") {
      if (!Array.isArray(block[1]) || block[1].some((x) => typeof x !== "string"))
        throw new Error('Notes block must be ["n", ["note", ...]].');
    } else if (kind === "s") {
      if (
        !Array.isArray(block[1]) ||
        block[1].some(
          (row) =>
            !Array.isArray(row) || row.length < 2 || row.some((x) => typeof x !== "string"),
        )
      )
        throw new Error(
          'Dialogue block must be ["s", [["speaker", "characters", "jyutping"], ...]].',
        );
    } else if (kind === "c") {
      if (
        typeof block[1] !== "string" ||
        !Array.isArray(block[2]) ||
        block[2].some(
          (row) =>
            !Array.isArray(row) || row.length < 2 || row.some((x) => typeof x !== "string"),
        )
      )
        throw new Error(
          'Vocabulary block must be ["c", "CATEGORY", [["characters", "jyutping", "meaning"], ...]].',
        );
    } else {
      throw new Error(`Unknown block type "${String(kind)}" (expected h, n, s or c).`);
    }
  }
}


// Translate a list of uncached strings in parallel sub-batches and store
// each sub-batch as soon as it lands, so progress is never lost when a
// later sub-batch fails or the call is cut short. Returns only the
// strings that were actually translated (fallbacks are not cached).
async function translateMissing(
  ctx: Ctx,
  lang: "fr" | "zh",
  missing: string[],
): Promise<Map<string, string>> {
  const db = ctx.db<typeof schema>();
  const done = new Map<string, string>();
  const target =
    lang === "fr" ? "French" : "Traditional Chinese as used in Hong Kong (繁體中文)";
  const chunks: string[][] = [];
  for (let i = 0; i < missing.length; i += 20) chunks.push(missing.slice(i, i + 20));
  let next = 0;
  async function worker() {
    while (next < chunks.length) {
      const chunk = chunks[next++];
      if (!chunk) return;
      try {
        const result = await ctx.inference.complete(
          `Translate each of these English strings from a Cantonese course into ${target}. ` +
            `They are vocabulary glosses, lesson titles and short grammar notes for Cantonese learners: ` +
            `keep the concise dictionary style, preserve numbers, punctuation and any Cantonese characters together with the jyutping pronunciation in parentheses right after them, exactly as written — never drop the characters or their jyutping, and never leave mentioned characters without their jyutping, ` +
            `and do not add explanations. Return exactly ${chunk.length} translations, in the same order as the input strings:\n` +
            chunk.map((text, i) => `${i + 1}. ${JSON.stringify(text)}`).join("\n"),
          { schema: z.object({ translations: z.array(z.string()).length(chunk.length) }) },
        );
        const rows = chunk.map((text, i) => ({
          lang,
          sourceHash: sourceHash(text),
          source: text,
          translated: result.translations[i] ?? text,
        }));
        for (const row of rows) done.set(row.source, row.translated);
        await db.insert(schema.contentTranslations).values(rows).onConflictDoNothing();
      } catch {
        // Translation unavailable for this sub-batch (e.g. shared-link
        // viewer): leave it uncached so a later call can retry.
      }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker()]);
  return done;
}

function sourceHash(text: string): string {
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 0x01000193);
    h2 = Math.imul(h2 ^ (c + i), 0x85ebca6b);
  }
  return `${text.length}-${(h1 >>> 0).toString(36)}${(h2 >>> 0).toString(36)}`;
}

/* ================= Sentence-by-sentence lesson translations =================
   Every dialogue / narration line can be shown with a teacher-style
   translation: natural wording in the interface language, translated in
   dialogue context (speaker, neighbouring lines, jyutping), plus a short
   note only when a final particle, idiom or register nuance would
   otherwise be lost. Results are cached per language + line + source
   text, so each sentence is translated once for everybody. */
type SentenceLine = {
  id: string;
  speaker: string;
  chars: string;
  jyut: string;
  section: string;
};
type SentenceTranslation = { text: string; note: string };

// Built-in lesson lines by id: for these, the server trusts its own
// catalogue (speaker, jyutping, section, lesson title) over whatever
// context a client sends, so the shared cache cannot be poisoned with
// crafted context for a real line.
const BUILT_IN_LINES = new Map<string, { title: string; line: SentenceLine }>();
for (const lesson of SENTENCE_LESSONS)
  for (const [id, speaker, chars, jyut, section] of lesson.lines)
    BUILT_IN_LINES.set(id, {
      title: lesson.title,
      line: { id, speaker, chars, jyut, section },
    });

function sentenceCacheKey(lang: string, line: SentenceLine): string {
  return sourceHash(`${lang}|${line.id}|${line.chars}`);
}

async function translateSentenceLines(
  ctx: Ctx,
  lang: "en" | "fr" | "zh",
  lessonTitle: string,
  lines: SentenceLine[],
): Promise<Map<string, SentenceTranslation>> {
  const db = ctx.db<typeof schema>();
  const done = new Map<string, SentenceTranslation>();
  if (!lines.length) return done;
  const keys = lines.map((line) => sentenceCacheKey(lang, line));
  const cached = await db
    .select()
    .from(schema.sentenceTranslations)
    .where(inArray(schema.sentenceTranslations.cacheKey, keys));
  const cachedByKey = new Map(cached.map((row) => [row.cacheKey, row]));
  const missing: { line: SentenceLine; index: number }[] = [];
  // Cached notes that mention characters without their jyutping
  // (written before that rule) are retranslated; the old translation
  // stays as a fallback if retranslation is unavailable.
  const fallback = new Map<string, SentenceTranslation>();
  lines.forEach((line, index) => {
    const row = cachedByKey.get(keys[index] ?? "");
    if (row && (lang === "zh" || !noteNeedsJyutping(row.note)))
      done.set(line.id, { text: row.translated, note: row.note });
    else {
      if (row) fallback.set(line.id, { text: row.translated, note: row.note });
      missing.push({ line, index });
    }
  });
  if (!missing.length) return done;

  const target =
    lang === "en"
      ? "English"
      : lang === "fr"
        ? "French"
        : "written Traditional Chinese (書面語，繁體字) as used in Hong Kong — convert the spoken Cantonese into standard written Chinese, not Cantonese colloquial characters";

  // Chunk consecutive missing lines so the model sees the dialogue flow;
  // long narration paragraphs get smaller chunks.
  const chunks: { line: SentenceLine; index: number }[][] = [];
  let chunk: { line: SentenceLine; index: number }[] = [];
  let chunkSize = 0;
  for (const item of missing) {
    const size = item.line.chars.length + item.line.jyut.length;
    if (chunk.length && (chunk.length >= 16 || chunkSize + size > 5200)) {
      chunks.push(chunk);
      chunk = [];
      chunkSize = 0;
    }
    chunk.push(item);
    chunkSize += size;
  }
  if (chunk.length) chunks.push(chunk);

  let next = 0;
  async function worker() {
    while (next < chunks.length) {
      const part = chunks[next++];
      if (!part || !part.length) return;
      const first = part[0];
      const last = part[part.length - 1];
      if (!first || !last) return;
      const before = lines[first.index - 1];
      const after = lines[last.index + 1];
      try {
        const result = await ctx.inference.complete(
          `You are a Cantonese teacher translating a lesson dialogue sentence by sentence for your students.\n` +
            `Lesson: ${JSON.stringify(lessonTitle)}\n` +
            `Translate each numbered Cantonese line below into ${target}, in dialogue order and in context. ` +
            `Write natural, idiomatic ${target} that a teacher would put under the sentence — faithful to the meaning, tone and politeness level, never word-for-word calque. ` +
            `Keep people's names as names (Latin names unchanged; Chinese names romanised from the jyutping without tone numbers), keep numbers, prices, times and dates exact, and keep questions as questions. ` +
            `Parenthesised optional words in the Cantonese may be read as present; parenthetical glosses like (=媽媽) are explanations, not part of the sentence. ` +
            `Convey final particles (呀, 啦, 呢, 㗎, 喎, 囉, 嘛, 咩…) through tone and wording. ` +
            `For each line also give a very short teacher's note in ${target} ONLY when a particle, idiom, classifier or register nuance would otherwise be lost (at most about 12 words, e.g. what 啦 (laa¹) adds here); otherwise the note is an empty string. Most lines need no note. ` +
            TEACHER_NOTE_JYUTPING_RULE +
            `Do not translate the speaker labels and do not add anything that is not in the line.\n` +
            (before
              ? `Context, previous line (do not translate): ${before.speaker ? before.speaker + ": " : ""}${before.chars}\n`
              : "") +
            part
              .map(
                (item, i) =>
                  `${i + 1}. ${item.line.section ? `[${item.line.section}] ` : ""}` +
                  `${item.line.speaker ? item.line.speaker + ": " : "(narration) "}` +
                  `${JSON.stringify(item.line.chars)}` +
                  (item.line.jyut ? ` (jyutping: ${item.line.jyut})` : ""),
              )
              .join("\n") +
            (after
              ? `\nContext, next line (do not translate): ${after.speaker ? after.speaker + ": " : ""}${after.chars}`
              : "") +
            `\nReturn exactly ${part.length} items, in the same order.`,
          {
            schema: z.object({
              items: z
                .array(z.object({ text: z.string().min(1), note: z.string() }))
                .length(part.length),
            }),
          },
        );
        const rows = part.map((item, i) => ({
          cacheKey: sentenceCacheKey(lang, item.line),
          lang,
          lineId: item.line.id,
          source: item.line.chars,
          translated: (result.items[i]?.text ?? "").trim(),
          note: superscriptNoteTones((result.items[i]?.note ?? "").trim()),
        }));
        for (const [i, item] of part.entries()) {
          const row = rows[i];
          if (row && row.translated)
            done.set(item.line.id, { text: row.translated, note: row.note });
          else {
            const old = fallback.get(item.line.id);
            if (old) done.set(item.line.id, old);
          }
        }
        await db
          .insert(schema.sentenceTranslations)
          .values(rows.filter((row) => row.translated))
          .onConflictDoNothing();
        // Rows retranslated for the jyutping-in-notes rule replace
        // their stale cached note.
        for (const [i, item] of part.entries()) {
          const row = rows[i];
          if (row && row.translated && fallback.has(item.line.id))
            await db
              .update(schema.sentenceTranslations)
              .set({ translated: row.translated, note: row.note })
              .where(eq(schema.sentenceTranslations.cacheKey, row.cacheKey));
        }
      } catch {
        for (const item of part) {
          const old = fallback.get(item.line.id);
          if (old && !done.has(item.line.id)) done.set(item.line.id, old);
        }
        // Translation unavailable for this chunk (e.g. shared-link
        // viewer): leave it uncached so a later call can retry; the
        // client shows an honest "not available yet" state.
      }
    }
  }
  await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
  return done;
}

/* Full playlist track list (Lam, 2026-12-30: the scrollable list
   must contain ALL titles of the playlist, not only part of it).
   YouTube's official RSS feed only ever returns the 15 most recent
   entries, so the complete list is read from the public playlist
   page itself: the first ~100 tracks are in ytInitialData
   (lockupViewModel entries) and the rest follow through the same
   continuation requests the page makes while scrolling
   (youtubei/v1/browse). The RSS feed is still fetched in parallel
   to enrich album/year for the tracks it covers and as a fallback
   if the page cannot be parsed. Result cached 6 hours. */
type PlaylistTrack = {
  videoId: string;
  title: string;
  artist: string;
  album: string;
  year: string;
};
const PLAYLIST_ID = "PLOKnHIaqNXMd7qh0g65tu20b69nlP14h1";

/* Extract ONLY the playlist's own items: on the first page that is
   the first section's item list; on continuation responses it is
   appendContinuationItemsAction.continuationItems. Walking the
   whole response instead also picks up the "related videos"
   continuation and then lists recommendations forever (2,100
   tracks for a 295-track playlist when this was first tried). */
function playlistItemsFromData(data: unknown): unknown[] | null {
  if (!data || typeof data !== "object") return null;
  const root = data as Record<string, unknown>;
  const actions = root.onResponseReceivedActions as unknown[] | undefined;
  if (Array.isArray(actions)) {
    for (const action of actions) {
      const items = (
        (action as Record<string, unknown>)?.appendContinuationItemsAction as
          | Record<string, unknown>
          | undefined
      )?.continuationItems;
      if (Array.isArray(items)) return items;
    }
  }
  const tabs = (
    (root.contents as Record<string, unknown> | undefined)
      ?.twoColumnBrowseResultsRenderer as Record<string, unknown> | undefined
  )?.tabs as unknown[] | undefined;
  const firstTab = tabs?.[0] as Record<string, unknown> | undefined;
  const sections = (
    (
      ((firstTab?.tabRenderer as Record<string, unknown> | undefined)
        ?.content as Record<string, unknown> | undefined)
        ?.sectionListRenderer as Record<string, unknown> | undefined
    )?.contents as unknown[] | undefined
  );
  const firstSection = sections?.[0] as Record<string, unknown> | undefined;
  const items = (
    (firstSection?.itemSectionRenderer as Record<string, unknown> | undefined)
      ?.contents as unknown[] | undefined
  );
  return Array.isArray(items) ? items : null;
}

function playlistTracksFromData(data: unknown, into: PlaylistTrack[], seen: Set<string>): string {
  const items = playlistItemsFromData(data);
  if (!items) return "";
  let continuation = "";
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const obj = item as Record<string, unknown>;
    const cont = obj.continuationItemViewModel as Record<string, unknown> | undefined;
    if (cont) {
      const token = (
        (
          (cont.continuationCommand as Record<string, unknown> | undefined)
            ?.innertubeCommand as Record<string, unknown> | undefined
        )?.continuationCommand as Record<string, unknown> | undefined
      )?.token;
      if (typeof token === "string" && token) continuation = token;
      continue;
    }
    const lockup = obj.lockupViewModel as Record<string, unknown> | undefined;
    if (!lockup || lockup.contentType !== "LOCKUP_CONTENT_TYPE_VIDEO") continue;
    const videoId = typeof lockup.contentId === "string" ? lockup.contentId : "";
    const meta = (lockup.metadata as Record<string, unknown> | undefined)
      ?.lockupMetadataViewModel as Record<string, unknown> | undefined;
    let title =
      ((meta?.title as Record<string, unknown> | undefined)?.content as string) ?? "";
    let artist = "";
    const rows = (
      (meta?.metadata as Record<string, unknown> | undefined)
        ?.contentMetadataViewModel as Record<string, unknown> | undefined
    )?.metadataRows as unknown[] | undefined;
    const firstRow = rows?.[0] as Record<string, unknown> | undefined;
    const firstPart = (firstRow?.metadataParts as unknown[] | undefined)?.[0] as
      | Record<string, unknown>
      | undefined;
    artist =
      (((firstPart?.text as Record<string, unknown> | undefined)?.content as string) ?? "")
        .replace(/\s*-\s*Topic$/i, "")
        .trim();
    const mv = title.match(/^(.+?)《(.+?)》/);
    if (mv) {
      artist = mv[1]?.trim() ?? artist;
      title = mv[2]?.trim() ?? title;
    }
    // Duplicates kept: the list must show every title of the
    // playlist exactly as it stands (2,295 entries, 2,174 unique
    // videos when checked), in playlist order.
    if (videoId && title) {
      seen.add(videoId);
      into.push({ videoId, title: title.trim(), artist, album: "", year: "" });
    }
  }
  return continuation;
}

async function fetchAllPlaylistTracks(): Promise<PlaylistTrack[]> {
  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
    "Accept-Language": "en-US,en;q=0.9",
    // YouTube always allowed: skip the EU consent interstitial so
    // the public playlist page data is returned directly.
    Cookie: "CONSENT=YES+cb.20240101-00-p0.en+FX+1; SOCS=CAI",
  };
  const res = await fetch(`https://www.youtube.com/playlist?list=${PLAYLIST_ID}`, {
    headers,
  });
  if (!res.ok) throw new Error(`playlist page ${res.status}`);
  const html = await res.text();
  const apiKey = html.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1] ?? "";
  const clientVersion =
    html.match(/"INNERTUBE_CONTEXT_CLIENT_VERSION":"([^"]+)"/)?.[1] ??
    "2.20241201.00.00";
  const marker = "var ytInitialData = ";
  const start = html.indexOf(marker);
  if (start < 0) throw new Error("playlist data not found");
  // Balanced-brace scan (string-aware) for the JSON object.
  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;
  for (let i = start + marker.length; i < html.length; i++) {
    const ch = html[i] ?? "";
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) {
        end = i + 1;
        break;
      }
    }
  }
  if (end < 0) throw new Error("playlist data truncated");
  const tracks: PlaylistTrack[] = [];
  const seen = new Set<string>();
  let continuation = playlistTracksFromData(
    JSON.parse(html.slice(start + marker.length, end)) as unknown,
    tracks,
    seen,
  );
  // Follow continuations until the whole playlist is listed
  // (2,295 videos when checked 2026-12-30; bounded at 40 pages
  // ≈ 4,000 tracks so a runaway continuation cannot loop forever).
  for (let page = 0; continuation && apiKey && page < 40; page++) {
    const contRes = await fetch(
      `https://www.youtube.com/youtubei/v1/browse?key=${apiKey}`,
      {
        method: "POST",
        headers: { ...headers, "Content-Type": "application/json" },
        body: JSON.stringify({
          context: {
            client: { clientName: "WEB", clientVersion, hl: "en" },
          },
          continuation,
        }),
      },
    );
    if (!contRes.ok) break;
    const before = tracks.length;
    continuation = playlistTracksFromData(
      (await contRes.json()) as unknown,
      tracks,
      seen,
    );
    if (tracks.length === before) break;
  }
  return tracks;
}

/* One generated-voice line, shared by the single and batch actions
   (batch = audio generation / preload for lessons, vocabulary and
   games, Lam 2026-12-30). Cached lines are free for everyone;
   uncached synthesis spends the configured voice provider, so it needs
   a verified viewer, Cantonese text only, and stays
   under a daily character cap reserved atomically per line. */
type SpeechResult = {
  ok: boolean;
  reason: string;
  url: string;
  provider: string;
  voice: string;
  cached: boolean;
};
let ttsUsageQueue: Promise<unknown> = Promise.resolve();
function reserveTtsChars(ctx: Ctx, chars: number): Promise<boolean> {
  const run = async (): Promise<boolean> => {
    const db = ctx.db<typeof schema>();
    const usageKey = `tts_usage_${new Date().toISOString().slice(0, 10)}`;
    const [usageRow] = await db
      .select()
      .from(schema.appSettings)
      .where(eq(schema.appSettings.key, usageKey))
      .limit(1);
    const usedToday = usageRow ? Number(usageRow.value) || 0 : 0;
    if (usedToday + chars > 200_000) return false;
    const values = {
      key: usageKey,
      value: String(usedToday + chars),
      updatedAt: new Date(),
    };
    await db
      .insert(schema.appSettings)
      .values(values)
      .onConflictDoUpdate({ target: schema.appSettings.key, set: values });
    return true;
  };
  const result = ttsUsageQueue.then(run, run);
  ttsUsageQueue = result.then(
    () => undefined,
    () => undefined,
  );
  return result;
}
async function synthesizeOne(
  ctx: Ctx,
  settings: VoiceSettings,
  signedIn: boolean,
  item: { text: string; gender: "f" | "m" | ""; variant: number; jyutping?: string; ipa?: string },
): Promise<SpeechResult> {
  if (!voiceConfigured(settings)) {
    return { ok: false, reason: "not_configured", url: "", provider: "", voice: "", cached: false };
  }
  const { voice, pitchPercent } = cloudVoiceFor(settings, item.gender, item.variant);
  /* jyutping/ipa request fields are accepted for compatibility
     with older clients but ignored (Lam, 2026-12-31: the
     哦 o³ pronunciation correction is cancelled, previous
     behaviour restored). */
  const cacheKey = await sha256Hex(
    [settings.provider, settings.region, voice, pitchPercent, item.text].join("|"),
  );
  const blobKey = `tts/${cacheKey}.mp3`;
  const db = ctx.db<typeof schema>();
  const [hit] = await db
    .select()
    .from(schema.ttsCache)
    .where(eq(schema.ttsCache.cacheKey, cacheKey))
    .limit(1);
  if (hit) {
    return {
      ok: true,
      reason: "",
      url: await ctx.blobs.getUrl(hit.blobKey),
      provider: settings.provider,
      voice,
      cached: true,
    };
  }
  if (!signedIn) {
    return { ok: false, reason: "not_configured", url: "", provider: settings.provider, voice, cached: false };
  }
  if (!/[\u4e00-\u9fff]/.test(item.text) || /https?:\/\//i.test(item.text)) {
    return { ok: false, reason: "invalid_text", url: "", provider: settings.provider, voice, cached: false };
  }
  if (!(await reserveTtsChars(ctx, item.text.length))) {
    return { ok: false, reason: "daily_limit", url: "", provider: settings.provider, voice, cached: false };
  }
  let audio: ArrayBuffer;
  try {
    audio =
      settings.provider === "microsoft"
        ? await synthesizeMicrosoft(settings, voice, pitchPercent, item.text)
        : await synthesizeAws(settings, voice, item.text);
  } catch (error) {
    return {
      ok: false,
      reason: error instanceof Error ? error.message : "provider_error",
      url: "",
      provider: settings.provider,
      voice,
      cached: false,
    };
  }
  await ctx.blobs.put(blobKey, audio, { contentType: "audio/mpeg" });
  await db
    .insert(schema.ttsCache)
    .values({ cacheKey, blobKey, provider: settings.provider, voice })
    .onConflictDoNothing();
  return {
    ok: true,
    reason: "",
    url: await ctx.blobs.getUrl(blobKey),
    provider: settings.provider,
    voice,
    cached: false,
  };
}
const speechResultSchema = z.object({
  ok: z.boolean(),
  reason: z.string(),
  url: z.string(),
  provider: z.string(),
  voice: z.string(),
  cached: z.boolean(),
});

/* ================= Backup export / restore =================
   One JSON file the owner can download and later restore from:
   app content only (lessons, vocabulary, playlist, lyrics, module
   settings, cultural notes). The client enriches the server export
   with the built-in lessons / vocabulary / playlist snapshot from
   its bundle, so the file is self-contained. Learner progress and
   provider settings are never exported. */
function backupRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function backupArray(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value)
    ? value.filter(
        (item): item is Record<string, unknown> =>
          Boolean(item) && typeof item === "object" && !Array.isArray(item),
      )
    : [];
}
function backupStr(value: unknown, max = 1000): string {
  return typeof value === "string" ? value.slice(0, max) : "";
}
function backupNum(value: unknown, fallback = 0): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}
function backupDate(value: unknown): Date | null {
  if (typeof value !== "string" || !value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}
const backupSectionsSchema = z.object({
  lessons: z.boolean().default(true),
  vocabulary: z.boolean().default(true),
  playlist: z.boolean().default(true),
  lyrics: z.boolean().default(true),
  extra: z.boolean().default(true),
  users: z.boolean().default(true),
});
const backupCountsSchema = z.object({
  books: z.number(),
  volumes: z.number(),
  lessons: z.number(),
  vocabulary: z.number(),
  playlistTracks: z.number(),
  lyrics: z.number(),
  users: z.number(),
});

const rawActions = {
  getState: defineAction({
    description:
      "Returns the saved state (language, XP, lesson progress, preferences incl. avatar, game results) for the signed-in account when a session token is given (learner profile or admin account), otherwise for the verified Muse viewer identity, otherwise saved=false and the client uses the progress kept on the visitor's device. Also returns the signed-in user (or null), whether the admin interface is available, whether the admin account still needs its first setup / default-password change, and generated-voice status.",
    request: z.object({ authToken: authTokenSchema }),
    response: z.object({
      state: stateSchema,
      saved: z.boolean(),
      isAdmin: z.boolean(),
      isSuperAdmin: z.boolean(),
      user: publicUserSchema.nullable(),
      adminSetupRequired: z.boolean(),
      voice: voiceStatusSchema,
      moduleSettings: moduleSettingsSchema,
      culturalNotes: z.array(culturalNoteSchema),
    }),
    async handler(ctx, args) {
      const session = await resolveSession(ctx, args.authToken);
      const key = session ? sessionStateKey(session) : viewerStateKey(ctx);
      const { state, saved } = key
        ? await loadState(ctx, key)
        : { state: DEFAULT_STATE, saved: false };
      // Preconfigured super-admin: the "admin" account exists from
      // the first load of every copy (default password, forced
      // change, setup code required outside the owner's Muse).
      const admin = await ensureAdminAccount(ctx, true);
      return {
        state,
        saved,
        // Admin panel: signed-in admin-rights accounts only.
        isAdmin: sessionIsAdmin(session),
        isSuperAdmin: sessionIsSuperAdmin(session),
        user: session
          ? session.kind === "admin"
            ? await publicAdmin(ctx, session.admin)
            : await publicProfile(ctx, session.profile)
          : null,
        adminSetupRequired: !admin || admin.isDefault === 1,
        voice: voiceStatus(await loadVoiceSettings(ctx)),
        moduleSettings: await loadModuleSettings(ctx),
        culturalNotes: await loadCulturalNotes(ctx),
      };
    },
  }),

  saveState: defineAction({
    description:
      "Saves the full state snapshot (language, XP, lesson progress, preferences incl. avatar, game results) under the signed-in account when a session token is given, otherwise under the verified Muse viewer identity. A guest on the public shared link stores nothing server-side; the client keeps that progress on the visitor's device.",
    request: z.object({ state: stateSchema, authToken: authTokenSchema }),
    response: z.object({
      ok: z.boolean(),
      updatedAt: z.string(),
      persisted: z.boolean(),
    }),
    async handler(ctx, args) {
      const session = await resolveSession(ctx, args.authToken);
      const key = session ? sessionStateKey(session) : viewerStateKey(ctx);
      if (key) await storeState(ctx, key, args.state);
      return {
        ok: true,
        updatedAt: new Date().toISOString(),
        persisted: key !== null,
      };
    },
  }),

  getCatalogVersion: defineAction({
    description:
      "Lightweight fingerprint of everything the administrator manages (books, volumes, lessons, vocabulary edits, song lyrics, voice settings), so every open client can poll cheaply and refresh as soon as an admin change must become visible to everyone.",
    request: z.object({}),
    response: z.object({ version: z.string() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [books, volumes, lessons, vocab, lyrics, settings] =
        await Promise.all([
          db.select({ updatedAt: schema.catalogBooks.updatedAt }).from(schema.catalogBooks),
          db.select({ updatedAt: schema.catalogVolumes.updatedAt }).from(schema.catalogVolumes),
          db.select({ updatedAt: schema.catalogLessons.updatedAt }).from(schema.catalogLessons),
          db.select({ updatedAt: schema.vocabOverrides.updatedAt }).from(schema.vocabOverrides),
          db.select({ updatedAt: schema.songLyrics.updatedAt }).from(schema.songLyrics),
          db.select({ updatedAt: schema.appSettings.updatedAt }).from(schema.appSettings),
        ]);
      const part = (rows: { updatedAt: Date }[]) =>
        `${rows.length}:` +
        `${rows.reduce((max, r) => Math.max(max, r.updatedAt.getTime()), 0)}:` +
        `${rows.reduce((sum, r) => sum + r.updatedAt.getTime(), 0)}`;
      return {
        version: [books, volumes, lessons, vocab, lyrics, settings]
          .map(part)
          .join("|"),
      };
    },
  }),

  getCatalog: defineAction({
    description:
      "Returns the admin-managed catalogue overlay: added/renamed books, volume labels, and added/edited/hidden lessons merged over the built-in course.",
    request: z.object({}),
    response: z.object({
      books: z.array(
        z.object({
          slot: z.number(),
          title: z.string(),
          meta: z.string(),
          deleted: z.boolean(),
        }),
      ),
      volumes: z.array(
        z.object({
          bookSlot: z.number(),
          vol: z.number(),
          label: z.string(),
          deleted: z.boolean(),
        }),
      ),
      lessons: z.array(
        z.object({
          slot: z.number(),
          bookSlot: z.number(),
          vol: z.number(),
          n: z.number(),
          titleZh: z.string(),
          titleEn: z.string(),
          body: lessonBodySchema,
          deleted: z.boolean(),
        }),
      ),
      vocabOverrides: z.array(
        z.object({
          origChars: z.string(),
          origJyut: z.string(),
          chars: z.string(),
          jyut: z.string(),
          meaning: z.string(),
          cat: z.string(),
          cefr: z.string(),
          deleted: z.boolean(),
        }),
      ),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const [books, volumes, lessons, vocabOverrides] = await Promise.all([
        db.select().from(schema.catalogBooks),
        db.select().from(schema.catalogVolumes),
        db.select().from(schema.catalogLessons),
        db.select().from(schema.vocabOverrides),
      ]);
      return {
        books: books.map((b) => ({
          slot: b.slot,
          title: b.title,
          meta: b.meta,
          deleted: b.deleted === 1,
        })),
        volumes: volumes.map((v) => ({
          bookSlot: v.bookSlot,
          vol: v.vol,
          label: v.label,
          deleted: v.deleted === 1,
        })),
        lessons: lessons.map((l) => ({
          slot: l.slot,
          bookSlot: l.bookSlot,
          vol: l.vol,
          n: l.n,
          titleZh: l.titleZh,
          titleEn: l.titleEn,
          body: parseJson<unknown[][]>(l.bodyJson, []),
          deleted: l.deleted === 1,
        })),
        vocabOverrides: vocabOverrides.map((v) => ({
          origChars: v.origChars,
          origJyut: v.origJyut,
          chars: v.chars,
          jyut: v.jyut,
          meaning: v.meaning,
          cat: v.cat,
          cefr: v.cefr,
          deleted: v.deleted === 1,
        })),
      };
    },
  }),

  adminSaveVocabOverride: defineAction({
    description:
      "Admin only: quickly edits one existing vocabulary word (characters, jyutping, meaning, category, CEFR level) or hides it; the change applies everywhere the word appears, immediately.",
    request: z.object({
      authToken: authTokenSchema,
      origChars: z.string().min(1).max(200),
      origJyut: z.string().max(300).default(""),
      chars: z.string().trim().min(1).max(200),
      jyut: z.string().trim().max(300).default(""),
      meaning: z.string().trim().max(1000).default(""),
      cat: z.string().trim().max(60).default(""),
      cefr: z.enum(["", "A1", "A2", "B1", "B2", "C1", "C2"]).default(""),
      deleted: z.boolean().default(false),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      const values = {
        origChars: args.origChars,
        origJyut: args.origJyut,
        chars: args.chars,
        jyut: args.jyut,
        meaning: args.meaning,
        cat: args.cat.toUpperCase(),
        cefr: args.cefr,
        deleted: args.deleted ? 1 : 0,
        updatedAt: new Date(),
      };
      await db
        .insert(schema.vocabOverrides)
        .values(values)
        .onConflictDoUpdate({
          target: [schema.vocabOverrides.origChars, schema.vocabOverrides.origJyut],
          set: values,
        });
      return { ok: true };
    },
  }),

  adminResetVocabOverride: defineAction({
    description:
      "Admin only: removes a quick vocabulary edit, restoring the word exactly as it was originally (also un-hides a hidden word).",
    request: z.object({
      authToken: authTokenSchema,
      origChars: z.string().min(1).max(200),
      origJyut: z.string().max(300).default(""),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.vocabOverrides)
        .where(
          and(
            eq(schema.vocabOverrides.origChars, args.origChars),
            eq(schema.vocabOverrides.origJyut, args.origJyut),
          ),
        );
      return { ok: true };
    },
  }),

  adminSaveBook: defineAction({
    description:
      "Admin only: adds a new book to the course or renames an existing book (built-in or added).",
    request: z.object({
      authToken: authTokenSchema,
      slot: z.number().int().min(0).max(500).nullable(),
      title: z.string().trim().min(1).max(120),
      meta: z.string().trim().max(300).default(""),
    }),
    response: z.object({ slot: z.number() }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      let slot = args.slot;
      if (slot === null) {
        const [top] = await db
          .select({ slot: schema.catalogBooks.slot })
          .from(schema.catalogBooks)
          .orderBy(desc(schema.catalogBooks.slot))
          .limit(1);
        slot = Math.max(2, (top?.slot ?? 1) + 1);
      }
      const values = {
        slot,
        title: args.title,
        meta: args.meta,
        deleted: 0,
        updatedAt: new Date(),
      };
      await db
        .insert(schema.catalogBooks)
        .values(values)
        .onConflictDoUpdate({ target: schema.catalogBooks.slot, set: values });
      return { slot };
    },
  }),

  adminDeleteBook: defineAction({
    description:
      "Admin only: hides or restores an added book. Built-in books can be renamed but not deleted, and a book with lessons must be emptied first.",
    request: z.object({
      authToken: authTokenSchema,
      slot: z.number().int().min(0).max(500),
      deleted: z.boolean(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      if (args.slot < 2 && args.deleted)
        throw new Error("Built-in books cannot be deleted; rename them or hide their lessons.");
      const db = ctx.db<typeof schema>();
      if (args.deleted) {
        const lessons = await db
          .select({ slot: schema.catalogLessons.slot })
          .from(schema.catalogLessons)
          .where(
            and(
              eq(schema.catalogLessons.bookSlot, args.slot),
              eq(schema.catalogLessons.deleted, 0),
            ),
          );
        if (lessons.length)
          throw new Error("This book still has lessons. Delete or move them first.");
      }
      await db
        .update(schema.catalogBooks)
        .set({ deleted: args.deleted ? 1 : 0, updatedAt: new Date() })
        .where(eq(schema.catalogBooks.slot, args.slot));
      return { ok: true };
    },
  }),

  adminSaveVolume: defineAction({
    description:
      "Admin only: creates a volume in a book or sets its label (volumes appear in the lesson list even before lessons are added).",
    request: z.object({
      authToken: authTokenSchema,
      bookSlot: z.number().int().min(0).max(500),
      vol: z.number().int().min(1).max(99),
      label: z.string().trim().max(120).default(""),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      const values = {
        bookSlot: args.bookSlot,
        vol: args.vol,
        label: args.label,
        deleted: 0,
        updatedAt: new Date(),
      };
      await db
        .insert(schema.catalogVolumes)
        .values(values)
        .onConflictDoUpdate({
          target: [schema.catalogVolumes.bookSlot, schema.catalogVolumes.vol],
          set: values,
        });
      return { ok: true };
    },
  }),

  adminDeleteVolume: defineAction({
    description:
      "Admin only: removes an empty volume label from a book; volumes containing lessons keep their lessons and cannot be removed until emptied.",
    request: z.object({
      authToken: authTokenSchema,
      bookSlot: z.number().int().min(0).max(500),
      vol: z.number().int().min(1).max(99),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.catalogVolumes)
        .where(
          and(
            eq(schema.catalogVolumes.bookSlot, args.bookSlot),
            eq(schema.catalogVolumes.vol, args.vol),
          ),
        );
      return { ok: true };
    },
  }),

  adminSaveLesson: defineAction({
    description:
      "Admin only: adds a lesson to a book/volume or edits an existing lesson's titles, placement and content blocks, without renumbering other lessons or touching learner progress.",
    request: z.object({
      authToken: authTokenSchema,
      slot: z.number().int().min(0).max(5000).nullable(),
      bookSlot: z.number().int().min(0).max(500),
      vol: z.number().int().min(1).max(99),
      n: z.number().int().min(1).max(999),
      titleZh: z.string().trim().min(1).max(200),
      titleEn: z.string().trim().max(300).default(""),
      body: lessonBodySchema,
    }),
    response: z.object({ slot: z.number() }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      validateLessonBody(args.body);
      const db = ctx.db<typeof schema>();
      let slot = args.slot;
      if (slot === null) {
        const [top] = await db
          .select({ slot: schema.catalogLessons.slot })
          .from(schema.catalogLessons)
          .orderBy(desc(schema.catalogLessons.slot))
          .limit(1);
        slot = Math.max(41, (top?.slot ?? 40) + 1);
      }
      const values = {
        slot,
        bookSlot: args.bookSlot,
        vol: args.vol,
        n: args.n,
        titleZh: args.titleZh,
        titleEn: args.titleEn,
        bodyJson: JSON.stringify(args.body),
        deleted: 0,
        updatedAt: new Date(),
      };
      await db
        .insert(schema.catalogLessons)
        .values(values)
        .onConflictDoUpdate({ target: schema.catalogLessons.slot, set: values });
      return { slot };
    },
  }),

  adminDeleteLesson: defineAction({
    description:
      "Admin only: hides a lesson from learners or restores a hidden lesson; progress already earned on it is kept.",
    request: z.object({
      authToken: authTokenSchema,
      slot: z.number().int().min(0).max(5000),
      deleted: z.boolean(),
      // Hiding a built-in lesson with no overlay row needs its current
      // content, which only the client bundle has; it passes it here so
      // the lesson can be restored exactly as it was.
      snapshot: z
        .object({
          bookSlot: z.number().int().min(0).max(500),
          vol: z.number().int().min(1).max(99),
          n: z.number().int().min(1).max(999),
          titleZh: z.string().min(1).max(200),
          titleEn: z.string().max(300),
          body: lessonBodySchema,
        })
        .optional(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      const [existing] = await db
        .select()
        .from(schema.catalogLessons)
        .where(eq(schema.catalogLessons.slot, args.slot))
        .limit(1);
      if (!existing) {
        if (!args.snapshot)
          throw new Error("Lesson snapshot missing; reload the admin page and try again.");
        validateLessonBody(args.snapshot.body);
        await db.insert(schema.catalogLessons).values({
          slot: args.slot,
          bookSlot: args.snapshot.bookSlot,
          vol: args.snapshot.vol,
          n: args.snapshot.n,
          titleZh: args.snapshot.titleZh,
          titleEn: args.snapshot.titleEn,
          bodyJson: JSON.stringify(args.snapshot.body),
          deleted: args.deleted ? 1 : 0,
          updatedAt: new Date(),
        });
      } else {
        await db
          .update(schema.catalogLessons)
          .set({ deleted: args.deleted ? 1 : 0, updatedAt: new Date() })
          .where(eq(schema.catalogLessons.slot, args.slot));
      }
      return { ok: true };
    },
  }),

  adminResetLesson: defineAction({
    description:
      "Admin only: removes the admin overlay for a built-in lesson, restoring its original built-in content.",
    request: z.object({
      authToken: authTokenSchema,
      slot: z.number().int().min(0).max(40),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.catalogLessons)
        .where(eq(schema.catalogLessons.slot, args.slot));
      return { ok: true };
    },
  }),

  adminParseLessonPaste: defineAction({
    description:
      "Admin only: intelligently parses a pasted dialogue or vocabulary list into structured lesson fields (speakers, characters, jyutping, translations, titles; or words with jyutping, meaning, category and estimated CEFR level) so the lesson editor can be prefilled for review before saving.",
    request: z.object({
      authToken: authTokenSchema,
      kind: z.enum(["dialogue", "vocab"]),
      text: z.string().trim().min(1).max(30_000),
      lang: z.enum(["en", "fr", "zh"]).default("en"),
    }),
    response: z.object({
      titleZh: z.string(),
      titleEn: z.string(),
      sectionTitle: z.string(),
      lines: z.array(
        z.object({
          speaker: z.string(),
          chars: z.string(),
          jyut: z.string(),
          translation: z.string(),
        }),
      ),
      groups: z.array(
        z.object({
          category: z.string(),
          words: z.array(
            z.object({
              chars: z.string(),
              jyut: z.string(),
              meaning: z.string(),
              cefr: z.string(),
            }),
          ),
        }),
      ),
    }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const translationLang =
        args.lang === "fr"
          ? "French"
          : args.lang === "zh"
            ? "written Traditional Chinese as used in Hong Kong"
            : "English";
      const common =
        `You are preparing a Cantonese lesson for a learning app. ` +
        `Jyutping must use superscript tone digits (aa³, hou², m⁴ goi¹), one space between syllables. ` +
        `Never invent dialogue or words that are not in the pasted text; only structure, ` +
        `complete missing jyutping/translations, and classify.`;
      if (args.kind === "dialogue") {
        const result = await ctx.inference.complete(
          `${common}\n\nParse this pasted Cantonese dialogue. It may be in any format: ` +
            `"Speaker: characters", with jyutping and/or translation on the same or following lines, ` +
            `pipe/tab separated, numbered, or plain lines alternating speakers. ` +
            `Extract: a short lesson title in characters (titleZh) and in English (titleEn) — ` +
            `from a title line if present, otherwise a faithful short title from the dialogue's topic; ` +
            `a section title (sectionTitle, e.g. "Dialogue 1" or the pasted section heading); ` +
            `and every replica in order with its speaker/character name (infer "A"/"B" only if no names ` +
            `are given but speakers clearly alternate; empty string for narration), the Cantonese ` +
            `characters exactly as pasted (punctuation kept), its jyutping (complete it if missing or ` +
            `convert tone numbers to superscript), and a natural translation into ${translationLang} ` +
            `(use the pasted translation if present, otherwise translate). ` +
            `Drop page numbers, URLs and formatting noise.\n\nPASTED DIALOGUE:\n${args.text}`,
          {
            schema: z.object({
              titleZh: z.string().max(200),
              titleEn: z.string().max(300),
              sectionTitle: z.string().max(120),
              lines: z
                .array(
                  z.object({
                    speaker: z.string().max(60),
                    chars: z.string().min(1).max(300),
                    jyut: z.string().max(300),
                    translation: z.string().max(400),
                  }),
                )
                .min(1)
                .max(200),
            }),
            timeout_secs: 120,
          },
        );
        return { ...result, groups: [] };
      }
      const result = await ctx.inference.complete(
        `${common}\n\nParse this pasted Cantonese vocabulary list. It may be in any format: ` +
          `one word per line with characters, jyutping, meaning, category and/or level in any ` +
          `order or separator (pipe, tab, dash, colon, parentheses), or grouped under headings. ` +
          `Group the words by category, using only these category names: NOUNS, VERBS, ADJECTIVES, ` +
          `EXPRESSIONS, CLASSIFIERS, NAMES, NUMERALS, PERSONAL PRONOUNS, DEMONSTRATIVES, TENSES, ` +
          `COUNTRIES, TIME, NEGATION, PROPER NOUNS, INTERROGATIVE FORM, PLACES, GRAMMAR. ` +
          `For each word give: characters exactly as pasted, jyutping (complete it if missing or ` +
          `convert tone numbers to superscript), a concise dictionary-style meaning in English ` +
          `(translate the pasted meaning into English if it is in another language), and an ` +
          `estimated CEFR level (A1, A2, B1, B2, C1 or C2) for a Cantonese learner — use the pasted ` +
          `level if present, otherwise estimate like a teacher (everyday concrete words A1–A2, ` +
          `abstract/formal/idiomatic vocabulary higher). Also extract a lesson title in characters ` +
          `(titleZh) and English (titleEn) if the paste contains one, otherwise leave them empty. ` +
          `Drop page numbers, URLs and formatting noise; do not add words that are not in the paste.\n\n` +
          `PASTED VOCABULARY:\n${args.text}`,
        {
          schema: z.object({
            titleZh: z.string().max(200),
            titleEn: z.string().max(300),
            groups: z
              .array(
                z.object({
                  category: z.string().max(60),
                  words: z
                    .array(
                      z.object({
                        chars: z.string().min(1).max(120),
                        jyut: z.string().max(200),
                        meaning: z.string().max(300),
                        cefr: z.enum(["A1", "A2", "B1", "B2", "C1", "C2"]),
                      }),
                    )
                    .min(1)
                    .max(300),
                }),
              )
              .min(1)
              .max(30),
          }),
          timeout_secs: 120,
        },
      );
      return { ...result, sectionTitle: "", lines: [] };
    },
  }),

  getVoiceStatus: defineAction({
    description:
      "Returns whether generated voices use a configured Microsoft Azure or AWS Polly provider (and which Cantonese voices).",
    request: z.object({}),
    response: voiceStatusSchema,
    async handler(ctx) {
      return voiceStatus(await loadVoiceSettings(ctx));
    },
  }),

  synthesizeSpeech: defineAction({
    description:
      "Synthesizes one Cantonese line with the configured Microsoft Azure (HiuMaan/HiuGaai/WanLung) or AWS Polly (Hiujin) voice, feminine or masculine per character, and returns a cached audio URL; reports not_configured when no provider is configured so the client uses the device voice.",
    request: z.object({
      authToken: authTokenSchema,
      text: z.string().trim().min(1).max(300),
      gender: z.enum(["f", "m", ""]).default(""),
      variant: z.number().int().min(0).max(9).default(0),
      jyutping: z.string().trim().max(80).default(""),
      ipa: z.string().trim().max(200).default(""),
    }),
    response: speechResultSchema,
    async handler(ctx, args) {
      const settings = await loadVoiceSettings(ctx);
      const signedIn =
        verifiedViewer(ctx) ||
        (await resolveSession(ctx, args.authToken)) !== null;
      return synthesizeOne(ctx, settings, signedIn, args);
    },
  }),

  synthesizeSpeechBatch: defineAction({
    description:
      "Audio generation / preload: synthesizes a batch of Cantonese lines or words (lessons, vocabulary, games) with the configured Microsoft Azure or AWS Polly voice and returns a cached audio URL per item, in order. Already-cached items are returned instantly; uncached synthesis requires a verified viewer and stays under the daily character cap (reason daily_limit / not_configured per item).",
    request: z.object({
      authToken: authTokenSchema,
      items: z
        .array(
          z.object({
            text: z.string().trim().min(1).max(300),
            gender: z.enum(["f", "m", ""]).default(""),
            variant: z.number().int().min(0).max(9).default(0),
            jyutping: z.string().trim().max(80).default(""),
            ipa: z.string().trim().max(200).default(""),
          }),
        )
        .min(1)
        .max(24),
    }),
    response: z.object({
      configured: z.boolean(),
      provider: z.string(),
      results: z.array(speechResultSchema),
    }),
    async handler(ctx, args) {
      const settings = await loadVoiceSettings(ctx);
      const signedIn =
        verifiedViewer(ctx) ||
        (await resolveSession(ctx, args.authToken)) !== null;
      const results: SpeechResult[] = new Array(args.items.length);
      let next = 0;
      async function worker() {
        while (next < args.items.length) {
          const i = next++;
          const item = args.items[i];
          if (!item) return;
          results[i] = await synthesizeOne(ctx, settings, signedIn, item);
        }
      }
      await Promise.all([worker(), worker(), worker()]);
      return {
        configured: voiceConfigured(settings),
        provider: voiceConfigured(settings) ? settings.provider : "",
        results,
      };
    },
  }),

  adminAudioCacheStatus: defineAction({
    description:
      "Admin only: how many generated-voice audios are already cached on the server (lessons, vocabulary and games preload), which provider is configured, and how many characters of the daily synthesis cap have been used today.",
    request: z.object({ authToken: authTokenSchema }),
    response: z.object({
      configured: z.boolean(),
      provider: z.string(),
      cachedAudios: z.number(),
      usedToday: z.number(),
      dailyLimit: z.number(),
    }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      const settings = await loadVoiceSettings(ctx);
      const rows = await db
        .select({ cacheKey: schema.ttsCache.cacheKey })
        .from(schema.ttsCache);
      const usageKey = `tts_usage_${new Date().toISOString().slice(0, 10)}`;
      const [usageRow] = await db
        .select()
        .from(schema.appSettings)
        .where(eq(schema.appSettings.key, usageKey))
        .limit(1);
      return {
        configured: voiceConfigured(settings),
        provider: voiceConfigured(settings) ? settings.provider : "",
        cachedAudios: rows.length,
        usedToday: usageRow ? Number(usageRow.value) || 0 : 0,
        dailyLimit: 200_000,
      };
    },
  }),

  translateTexts: defineAction({
    description:
      "Translates English course content (vocabulary glosses, lesson titles, grammar notes) into French or Traditional Chinese, caching each string so it is translated only once.",
    request: z.object({
      lang: z.enum(["fr", "zh"]),
      texts: z.array(z.string().min(1).max(600)).min(1).max(80),
    }),
    response: z.object({ translations: z.array(z.string()) }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const unique = [...new Set(args.texts)];
      const hashes = unique.map(sourceHash);
      const cached = await db
        .select()
        .from(schema.contentTranslations)
        .where(
          and(
            eq(schema.contentTranslations.lang, args.lang),
            inArray(schema.contentTranslations.sourceHash, hashes),
          ),
        );
      const bySource = new Map<string, string>();
      for (const row of cached) bySource.set(row.source, row.translated);
      // Only built-in course strings may trigger (paid) inference;
      // arbitrary submitted text is echoed back untranslated.
      const catalogue = new Set(CONTENT_STRINGS);
      const missing = unique.filter(
        (text) => !bySource.has(text) && catalogue.has(text),
      );
      if (missing.length) {
        const translated = await translateMissing(ctx, args.lang, missing);
        for (const [source, text] of translated) bySource.set(source, text);
      }
      return { translations: args.texts.map((text) => bySource.get(text) ?? text) };
    },
  }),

  getTranslationCache: defineAction({
    description:
      "Returns every cached French or Traditional Chinese translation of the course content at once, so the interface can display them instantly without waiting on translation calls.",
    request: z.object({ lang: z.enum(["fr", "zh"]) }),
    response: z.object({
      entries: z.array(z.tuple([z.string(), z.string()])),
      total: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select({
          source: schema.contentTranslations.source,
          translated: schema.contentTranslations.translated,
        })
        .from(schema.contentTranslations)
        .where(eq(schema.contentTranslations.lang, args.lang));
      return {
        entries: rows.map((row) => [row.source, row.translated] as [string, string]),
        total: CONTENT_STRINGS.length,
      };
    },
  }),

  warmTranslations: defineAction({
    description:
      "Pre-translates the fixed built-in course content into French and/or Traditional Chinese in the background and caches it on the server (each string is translated once), returning how many strings remain so the caller can continue until the cache is complete.",
    request: z.object({
      lang: z.enum(["fr", "zh", "both"]).default("both"),
      limit: z.number().int().min(1).max(6000).default(120),
    }),
    response: z.object({
      pairs: z.array(
        z.object({ lang: z.enum(["fr", "zh"]), source: z.string(), translated: z.string() }),
      ),
      remaining: z.number(),
      total: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const langs: ("fr" | "zh")[] = args.lang === "both" ? ["fr", "zh"] : [args.lang];
      // No gate: warming only ever translates the fixed
      // built-in course catalogue and caches each string once, so the
      // spend is bounded — and a shared-link copy (whose stored
      // progress is its own) can fill its
      // own translation cache instead of showing "not available yet".
      const pairs: { lang: "fr" | "zh"; source: string; translated: string }[] = [];
      let remaining = 0;
      let budget = args.limit;
      const startedAt = Date.now();
      for (const lang of langs) {
        const rows = await db
          .select({ source: schema.contentTranslations.source })
          .from(schema.contentTranslations)
          .where(eq(schema.contentTranslations.lang, lang));
        const cached = new Set(rows.map((row) => row.source));
        let missing = CONTENT_STRINGS.filter((text) => !cached.has(text));
        // Large limits (the post-submit pre-translation) keep going in
        // batches until done or the time budget is nearly used; small
        // limits (background warming from the page) do one batch.
        while (missing.length && budget > 0) {
          const batch = missing.slice(0, Math.min(budget, 240));
          const translated = await translateMissing(ctx, lang, batch);
          for (const [source, text] of translated) pairs.push({ lang, source, translated: text });
          budget -= batch.length;
          missing = missing.filter((text) => !translated.has(text));
          if (!translated.size) break;
          if (Date.now() - startedAt > 8 * 60_000) break;
        }
        remaining += missing.length;
      }
      return { pairs, remaining, total: CONTENT_STRINGS.length * langs.length };
    },
  }),

  translateSentences: defineAction({
    description:
      "Translates the dialogue and narration lines of one lesson sentence by sentence into English, French or written Traditional Chinese, teacher-style with an occasional short note, caching each sentence on the server.",
    request: z.object({
      authToken: authTokenSchema,
      lang: z.enum(["en", "fr", "zh"]),
      lessonTitle: z.string().max(200).default(""),
      lines: z
        .array(
          z.object({
            id: z.string().min(1).max(40),
            speaker: z.string().max(60).default(""),
            chars: z.string().min(1).max(1200),
            jyut: z.string().max(2500).default(""),
            section: z.string().max(80).default(""),
          }),
        )
        .min(1)
        .max(60),
    }),
    response: z.object({
      items: z.array(
        z.object({ id: z.string(), text: z.string(), note: z.string(), ok: z.boolean() }),
      ),
    }),
    async handler(ctx, args) {
      // Built-in lines are translated from the server catalogue, in
      // lesson groups; only admin-added lesson lines use client context.
      const signedIn =
        verifiedViewer(ctx) ||
        (await resolveSession(ctx, args.authToken)) !== null;
      const groups = new Map<string, SentenceLine[]>();
      for (const line of args.lines) {
        const builtIn = BUILT_IN_LINES.get(line.id);
        const useBuiltIn = builtIn && builtIn.line.chars === line.chars;
        // Arbitrary (non-catalogue) text only translates for a
        // verified viewer, so the shared link cannot spend freely.
        if (!useBuiltIn && !signedIn) continue;
        const title = useBuiltIn ? builtIn.title : args.lessonTitle;
        const effective = useBuiltIn ? builtIn.line : line;
        const group = groups.get(title) ?? [];
        group.push(effective);
        groups.set(title, group);
      }
      const translated = new Map<string, SentenceTranslation>();
      for (const [title, lines] of groups) {
        const part = await translateSentenceLines(ctx, args.lang, title, lines);
        for (const [id, value] of part) translated.set(id, value);
      }
      return {
        items: args.lines.map((line) => {
          const hit = translated.get(line.id);
          return hit
            ? { id: line.id, text: hit.text, note: hit.note, ok: true }
            : { id: line.id, text: "", note: "", ok: false };
        }),
      };
    },
  }),

  getSentenceTranslationCache: defineAction({
    description:
      "Returns every cached sentence-by-sentence lesson translation for one language at once, so lessons display their translations instantly without waiting on translation calls.",
    request: z.object({ lang: z.enum(["en", "fr", "zh"]) }),
    response: z.object({
      entries: z.array(z.tuple([z.string(), z.string(), z.string(), z.string()])),
      total: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select({
          lineId: schema.sentenceTranslations.lineId,
          source: schema.sentenceTranslations.source,
          translated: schema.sentenceTranslations.translated,
          note: schema.sentenceTranslations.note,
        })
        .from(schema.sentenceTranslations)
        .where(eq(schema.sentenceTranslations.lang, args.lang));
      return {
        // Entries whose teacher's note mentions characters without
        // jyutping are left out, so the client re-requests those
        // lines and they are retranslated under the current rule.
        entries: rows
          .filter((row) => args.lang === "zh" || !noteNeedsJyutping(row.note))
          .map(
            (row) => [row.lineId, row.source, row.translated, row.note] as [
              string,
              string,
              string,
              string,
            ],
          ),
        total: SENTENCE_LESSONS.reduce((n, lesson) => n + lesson.lines.length, 0),
      };
    },
  }),

  warmSentenceTranslations: defineAction({
    description:
      "Pre-translates the built-in lessons' dialogue and narration lines sentence by sentence into the server cache (one language, or all of English/French/Traditional Chinese with lang \"all\"; each sentence is translated once), returning how many sentences remain.",
    request: z.object({
      lang: z.enum(["en", "fr", "zh", "all"]).default("all"),
      limit: z.number().int().min(1).max(3000).default(3000),
    }),
    response: z.object({
      done: z.number(),
      remaining: z.number(),
      total: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const langs: ("en" | "fr" | "zh")[] =
        args.lang === "all" ? ["en", "fr", "zh"] : [args.lang];
      // No gate, same reasoning as warmTranslations: only the
      // fixed built-in lesson lines are translated, each cached once,
      // so a shared-link copy can fill its own cache.
      const perLangTotal = SENTENCE_LESSONS.reduce(
        (n, lesson) => n + lesson.lines.length,
        0,
      );
      let budget = args.limit;
      let done = 0;
      const startedAt = Date.now();
      // Lesson jobs across all requested languages, a few at a time;
      // each job translates its missing lines in dialogue context.
      type Job = { lang: "en" | "fr" | "zh"; title: string; lines: SentenceLine[]; missingIds: string[] };
      const jobs: Job[] = [];
      for (const lang of langs) {
        const rows = await db
          .select({
            cacheKey: schema.sentenceTranslations.cacheKey,
            note: schema.sentenceTranslations.note,
          })
          .from(schema.sentenceTranslations)
          .where(eq(schema.sentenceTranslations.lang, lang));
        const cached = new Set(
          rows
            .filter((row) => lang === "zh" || !noteNeedsJyutping(row.note))
            .map((row) => row.cacheKey),
        );
        for (const lesson of SENTENCE_LESSONS) {
          const lines: SentenceLine[] = lesson.lines.map(
            ([id, speaker, chars, jyut, section]) => ({ id, speaker, chars, jyut, section }),
          );
          const missingIds = lines
            .filter((line) => !cached.has(sentenceCacheKey(lang, line)))
            .map((line) => line.id);
          if (missingIds.length)
            jobs.push({ lang, title: lesson.title, lines, missingIds });
        }
      }
      let next = 0;
      let stalled = false;
      async function jobWorker() {
        while (next < jobs.length && budget > 0 && !stalled) {
          if (Date.now() - startedAt > 8.5 * 60_000) return;
          const job = jobs[next++];
          if (!job) return;
          budget -= job.missingIds.length;
          const translated = await translateSentenceLines(ctx, job.lang, job.title, job.lines);
          const added = job.missingIds.filter((id) => translated.has(id)).length;
          // Stop early when nothing new could be translated
          // (inference unavailable for this viewer).
          if (!added) stalled = true;
          done += added;
        }
      }
      await Promise.all([jobWorker(), jobWorker(), jobWorker()]);
      let remaining = 0;
      for (const lang of langs) {
        const rows = await db
          .select({
            cacheKey: schema.sentenceTranslations.cacheKey,
            note: schema.sentenceTranslations.note,
          })
          .from(schema.sentenceTranslations)
          .where(eq(schema.sentenceTranslations.lang, lang));
        const cachedAfter = new Set(
          rows
            .filter((row) => lang === "zh" || !noteNeedsJyutping(row.note))
            .map((row) => row.cacheKey),
        );
        for (const lesson of SENTENCE_LESSONS)
          for (const [id, , chars] of lesson.lines)
            if (
              !cachedAfter.has(
                sentenceCacheKey(lang, { id, speaker: "", chars, jyut: "", section: "" }),
              )
            )
              remaining++;
      }
      return { done, remaining, total: perLangTotal * langs.length };
    },
  }),


  prewarmAllTranslations: defineAction({
    description:
      "Admin only: fills every translation cache for the fixed built-in course (sentence-by-sentence lesson translations in English, French and Traditional Chinese, plus French/Traditional Chinese course-content strings) so lessons display translations instantly, including on a shared-link copy re-synced from this space. Each string is translated once and cached. Safe to call again when complete.",
    request: z.object({ authToken: authTokenSchema }),
    response: z.object({
      sentenceRemaining: z.number(),
      contentRemaining: z.number(),
    }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      const startedAt = Date.now();
      const timeLeft = () => Date.now() - startedAt < 8.5 * 60_000;
      // Sentence translations, lesson by lesson, a few at a time.
      type Job = { lang: "en" | "fr" | "zh"; title: string; lines: SentenceLine[] };
      const jobs: Job[] = [];
      for (const lang of ["en", "fr", "zh"] as const) {
        const rows = await db
          .select({
            cacheKey: schema.sentenceTranslations.cacheKey,
            note: schema.sentenceTranslations.note,
          })
          .from(schema.sentenceTranslations)
          .where(eq(schema.sentenceTranslations.lang, lang));
        const cached = new Set(
          rows
            .filter((row) => lang === "zh" || !noteNeedsJyutping(row.note))
            .map((row) => row.cacheKey),
        );
        for (const lesson of SENTENCE_LESSONS) {
          const lines: SentenceLine[] = lesson.lines.map(
            ([id, speaker, chars, jyut, section]) => ({ id, speaker, chars, jyut, section }),
          );
          if (lines.some((line) => !cached.has(sentenceCacheKey(lang, line))))
            jobs.push({ lang, title: lesson.title, lines });
        }
      }
      let next = 0;
      async function jobWorker() {
        while (next < jobs.length && timeLeft()) {
          const job = jobs[next++];
          if (!job) return;
          await translateSentenceLines(ctx, job.lang, job.title, job.lines);
        }
      }
      await Promise.all([jobWorker(), jobWorker(), jobWorker()]);
      // Course-content strings (French / Traditional Chinese).
      for (const lang of ["fr", "zh"] as const) {
        while (timeLeft()) {
          const rows = await db
            .select({ source: schema.contentTranslations.source })
            .from(schema.contentTranslations)
            .where(eq(schema.contentTranslations.lang, lang));
          const cached = new Set(rows.map((row) => row.source));
          const missing = CONTENT_STRINGS.filter((text) => !cached.has(text));
          if (!missing.length) break;
          const translated = await translateMissing(ctx, lang, missing.slice(0, 240));
          if (!translated.size) break;
        }
      }
      let sentenceRemaining = 0;
      for (const lang of ["en", "fr", "zh"] as const) {
        const rows = await db
          .select({
            cacheKey: schema.sentenceTranslations.cacheKey,
            note: schema.sentenceTranslations.note,
          })
          .from(schema.sentenceTranslations)
          .where(eq(schema.sentenceTranslations.lang, lang));
        const cached = new Set(
          rows
            .filter((row) => lang === "zh" || !noteNeedsJyutping(row.note))
            .map((row) => row.cacheKey),
        );
        for (const lesson of SENTENCE_LESSONS)
          for (const [id, , chars] of lesson.lines)
            if (!cached.has(sentenceCacheKey(lang, { id, speaker: "", chars, jyut: "", section: "" })))
              sentenceRemaining++;
      }
      let contentRemaining = 0;
      for (const lang of ["fr", "zh"] as const) {
        const rows = await db
          .select({ source: schema.contentTranslations.source })
          .from(schema.contentTranslations)
          .where(eq(schema.contentTranslations.lang, lang));
        const cached = new Set(rows.map((row) => row.source));
        contentRemaining += CONTENT_STRINGS.filter((text) => !cached.has(text)).length;
      }
      return { sentenceRemaining, contentRemaining };
    },
  }),

  getPlaylistTracks: defineAction({
    description:
      "Returns track metadata (title, artist, album and year when YouTube provides them) for Lam's ASIA - CANTOPOP YouTube Music playlist, read in full from the public playlist page (the RSS feed only returns the 15 most recent entries, so continuations are followed until every title is listed) and cached for seven days. The client preloads a hard-coded snapshot and only calls this on a manual playlist refresh (force=true bypasses the cache); each track also says whether lyrics have been added for it (hasLyrics).",
    request: z.object({ force: z.boolean().optional() }),
    response: z.object({
      tracks: z.array(
        z.object({
          videoId: z.string(),
          title: z.string(),
          artist: z.string(),
          album: z.string(),
          year: z.string(),
          hasLyrics: z.boolean(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      // Which songs already have lyrics, for the indicator shown to
      // every user (guest, learner or admin) in the scrollable list.
      const withLyrics = async (
        tracks: { videoId: string; title: string; artist: string; album: string; year: string }[],
      ) => {
        let ids = new Set<string>();
        try {
          const rows = await db
            .select({ videoId: schema.songLyrics.videoId, text: schema.songLyrics.lyricsText })
            .from(schema.songLyrics);
          ids = new Set(rows.filter((r) => r.text.trim()).map((r) => r.videoId));
        } catch {
          // Lyrics table unreadable: list the songs without badges.
        }
        return { tracks: tracks.map((tr) => ({ ...tr, hasLyrics: ids.has(tr.videoId) })) };
      };
      const cacheKey = "playlist_tracks_v5";
      const [cached] = await db
        .select()
        .from(schema.appSettings)
        .where(eq(schema.appSettings.key, cacheKey))
        .limit(1);
      if (cached) {
        try {
          const parsed = JSON.parse(cached.value) as {
            at: number;
            tracks: PlaylistTrack[];
          };
          if (!args.force && Date.now() - parsed.at < 7 * 24 * 60 * 60_000 && parsed.tracks.length) {
            return withLyrics(parsed.tracks);
          }
        } catch {
          // fall through to a fresh fetch
        }
      }
      const decode = (text: string) =>
        text
          .replace(/&lt;/g, "<").replace(/&gt;/g, ">")
          .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
          .replace(/&amp;/g, "&").trim();
      /* RSS feed (15 most recent entries only): album/year enrichment
         and fallback. The complete list comes from the playlist page
         + continuations (fetchAllPlaylistTracks). */
      const fetchFeed = async (): Promise<PlaylistTrack[]> => {
        const res = await fetch(
          `https://www.youtube.com/feeds/videos.xml?playlist_id=${PLAYLIST_ID}`,
          { headers: { Cookie: "CONSENT=YES+cb.20240101-00-p0.en+FX+1; SOCS=CAI" } },
        );
        if (!res.ok) throw new Error(`feed ${res.status}`);
        const xml = await res.text();
        const tracks: PlaylistTrack[] = [];
        for (const entry of xml.split("<entry>").slice(1)) {
          const pick = (re: RegExp) => decode(entry.match(re)?.[1] ?? "");
          const videoId = pick(/<yt:videoId>([^<]+)<\/yt:videoId>/);
          let title = pick(/<title>([^<]+)<\/title>/);
          let artist = pick(/<author>\s*<name>([^<]+)<\/name>/)
            .replace(/\s*-\s*Topic$/i, "");
          const description = pick(
            /<media:description>([\s\S]*?)<\/media:description>/,
          );
          let album = "";
          let year = "";
          if (/^Provided to YouTube by/.test(description)) {
            const blocks = description.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
            if (blocks[2]) album = blocks[2];
            year =
              description.match(/℗\s*(\d{4})/)?.[1] ??
              description.match(/Released on:\s*(\d{4})/)?.[1] ??
              "";
          }
          const mv = title.match(/^(.+?)《(.+?)》/);
          if (mv) {
            artist = mv[1]?.trim() ?? artist;
            title = mv[2]?.trim() ?? title;
          }
          if (videoId && title) tracks.push({ videoId, title, artist, album, year });
        }
        return tracks;
      };
      const [full, feed] = await Promise.all([
        fetchAllPlaylistTracks().catch(() => [] as PlaylistTrack[]),
        fetchFeed().catch(() => [] as PlaylistTrack[]),
      ]);
      let tracks = full;
      if (tracks.length) {
        const feedById = new Map(feed.map((tr) => [tr.videoId, tr]));
        tracks = tracks.map((tr) => {
          const extra = feedById.get(tr.videoId);
          return extra
            ? { ...tr, album: tr.album || extra.album, year: tr.year || extra.year }
            : tr;
        });
      } else {
        tracks = feed;
      }
      if (tracks.length) {
        const values = {
          key: cacheKey,
          value: JSON.stringify({ at: Date.now(), tracks }),
          updatedAt: new Date(),
        };
        await db
          .insert(schema.appSettings)
          .values(values)
          .onConflictDoUpdate({ target: schema.appSettings.key, set: values });
        return withLyrics(tracks);
      }
      if (cached) {
        try {
          const parsed = JSON.parse(cached.value) as { tracks: PlaylistTrack[] };
          return withLyrics(parsed.tracks ?? []);
        } catch {
          return { tracks: [] };
        }
      }
      return { tracks: [] };
    },
  }),

  getLyricsVideoIds: defineAction({
    description:
      "Returns only the video ids of playlist songs that have lyrics saved, plus the ids whose lyrics the administrator deleted (tombstones), so the preloaded (hard-coded) song list can show its lyrics badges without re-downloading every title and artist, and the bundled lyrics snapshot is only shown for songs that were not deleted.",
    request: z.object({}),
    response: z.object({
      videoIds: z.array(z.string()),
      deletedVideoIds: z.array(z.string()),
    }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      try {
        const rows = await db
          .select({ videoId: schema.songLyrics.videoId, text: schema.songLyrics.lyricsText })
          .from(schema.songLyrics);
        return {
          videoIds: rows.filter((r) => r.text.trim()).map((r) => r.videoId),
          deletedVideoIds: rows
            .filter((r) => !r.text.trim())
            .map((r) => r.videoId),
        };
      } catch {
        return { videoIds: [], deletedVideoIds: [] };
      }
    },
  }),

  cantoneseTool: defineAction({
    description:
      "Verified viewer only (owner or connection; the public link uses the offline tools): Cantonese tools — converts Chinese characters to jyutping with superscript tone numbers, or translates Cantonese text into the chosen language (English, French or written Traditional Chinese), returning jyutping, translation and an optional short teacher's note.",
    request: z.object({
      authToken: authTokenSchema,
      mode: z.enum(["jyutping", "translate"]),
      lang: z.enum(["en", "fr", "zh"]).default("fr"),
      text: z.string().trim().min(1).max(2000),
    }),
    response: z.object({
      ok: z.boolean(),
      jyutping: z.string(),
      translation: z.string(),
      note: z.string(),
    }),
    async handler(ctx, args) {
      const signedIn =
        verifiedViewer(ctx) ||
        (await resolveSession(ctx, args.authToken)) !== null;
      if (!signedIn) throw new Error("The online refinement is available when signed in (Profile tab) or in the owner's Muse; the offline tools work everywhere.");
      const target =
        args.lang === "fr"
          ? "French"
          : args.lang === "zh"
            ? "written Traditional Chinese"
            : "English";
      try {
        const result = await ctx.inference.complete(
          args.mode === "jyutping"
            ? `You are a Cantonese teacher. Give the Cantonese jyutping romanisation of the following text, one syllable per Chinese character, each tone number written as a superscript (¹²³⁴⁵⁶, e.g. hou²). Keep the line breaks and punctuation of the original; leave non-Chinese words as they are. Use the reading each character has in this context (watch polyphonic characters). translation and note stay empty.\n` +
                args.text
            : `You are a Cantonese teacher. Translate the following Cantonese text into ${target}, naturally and faithfully. Also give its Cantonese jyutping romanisation, one syllable per Chinese character, each tone number written as a superscript (¹²³⁴⁵⁶, e.g. hou²), keeping line breaks. note is a very short teacher's note in ${target} ONLY when a particle, idiom, slang or register nuance would otherwise be lost (at most about 20 words); otherwise an empty string. ` +
                TEACHER_NOTE_JYUTPING_RULE +
                `\n` +
                args.text,
          {
            schema: z.object({
              jyutping: z.string(),
              translation: z.string(),
              note: z.string(),
            }),
          },
        );
        const sup = (jyut: string) =>
          jyut.replace(
            /([A-Za-z])([1-6])(?![0-9])/g,
            (_m, letter: string, tone: string) =>
              letter + "¹²³⁴⁵⁶"[Number(tone) - 1],
          );
        return {
          ok: true,
          jyutping: sup(result.jyutping).slice(0, 6000),
          translation: result.translation.slice(0, 6000),
          note: superscriptNoteTones(result.note).slice(0, 500),
        };
      } catch {
        return { ok: false, jyutping: "", translation: "", note: "" };
      }
    },
  }),

  getSongLyrics: defineAction({
    description:
      "Display only: returns the lyrics the administrator saved for a Cantopop playlist song (by YouTube video id), with the annotation stored at save time (computed by the app's offline jyutping and translation modules, never AI) — characters, jyutping with superscript tones, translation with its per-line path trace ([TRANSLATION_MEMORY]/[PHRASE_TABLE]/[IMPROVED_RULES]/[FALLBACK_DICT]/[LOW_CONFIDENCE]/[NMT]/[MANUAL]), teacher's notes and key vocabulary in the chosen interface language — or exists=false when the administrator has not added lyrics for this song yet. Nothing is generated on display; the client fills any gap from the same offline modules.",
    request: z.object({
      videoId: z.string().trim().min(6).max(20),
      lang: z.enum(["en", "fr", "zh"]).default("fr"),
    }),
    response: z.object({
      exists: z.boolean(),
      deleted: z.boolean(),
      title: z.string(),
      artist: z.string(),
      text: z.string(),
      lines: z.array(
        z.object({
          chars: z.string(),
          jyut: z.string(),
          translation: z.string(),
          note: z.string(),
          confidence: z.number().optional(),
          lowConfidence: z.boolean().optional(),
          path: z.enum(["TRANSLATION_MEMORY", "PHRASE_TABLE", "IMPROVED_RULES", "FALLBACK_DICT", "LOW_CONFIDENCE", "NMT", "MANUAL"]).optional(),
          model: z.string().optional(),
          elapsedMs: z.number().optional(),
          downloadedBytes: z.number().optional(),
          noteRegion: z.enum(["", "canton", "hk", "both"]).optional(),
          edited: z.boolean().optional(),
        }),
      ),
      vocab: z.array(
        z.object({
          chars: z.string(),
          jyut: z.string(),
          meaning: z.string(),
          region: z.enum(["", "canton", "hk", "both"]).optional(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(schema.songLyrics)
        .where(eq(schema.songLyrics.videoId, args.videoId))
        .limit(1);
      if (!row) {
        return { exists: false, deleted: false, title: "", artist: "", text: "", lines: [], vocab: [] };
      }
      if (!row.lyricsText.trim()) {
        /* Tombstone: the administrator deleted these lyrics. The
           client must not fall back to the bundled snapshot. */
        return { exists: false, deleted: true, title: row.title, artist: row.artist, text: "", lines: [], vocab: [] };
      }
      const stored = parseJson<Partial<Record<string, unknown>>>(
        row.annotationJson,
        {},
      );
      const annotations: Partial<Record<string, LyricsAnnotation>> = {
        en: sanitizeLyricsAnnotation(stored.en),
        fr: sanitizeLyricsAnnotation(stored.fr),
        zh: sanitizeLyricsAnnotation(stored.zh),
      };
      const annotation = annotations[args.lang];
      /* No generation on display (offline annotation is stored at
         save time; the client fills gaps offline). Jyutping does
         not depend on the interface language: if this language has
         no (complete) stored annotation, borrow the jyutping line
         by line from any other stored language. Translation is
         deliberately NOT borrowed from another language — the
         client fills it in the displayed language from its offline
         translation module instead of showing e.g. English under a
         French interface. */
      const fallbackJyut = new Map<string, string>();
      for (const other of Object.values(annotations))
        for (const line of other?.lines ?? [])
          if (line.jyut && !fallbackJyut.has(line.chars))
            fallbackJyut.set(line.chars, line.jyut);
      const withJyut = (lines: LyricsAnnotation["lines"]) =>
        lines.map((line) => ({
          ...line,
          jyut: line.jyut || fallbackJyut.get(line.chars) || "",
        }));
      const lines = annotation?.lines?.length
        ? withJyut(annotation.lines)
        : withJyut(
            row.lyricsText
              .split(/\r?\n/)
              .map((line) => line.trim())
              .filter(Boolean)
              .map((chars) => ({ chars, jyut: "", translation: "", note: "" })),
          );
      return {
        exists: true,
        deleted: false,
        title: row.title,
        artist: row.artist,
        text: row.lyricsText,
        lines,
        vocab: annotation?.vocab ?? [],
      };
    },
  }),

  adminListSongLyrics: defineAction({
    description:
      "Admin only: lists every playlist song that already has lyrics saved by the administrator (video id, title, artist, saved lyrics text, line count, last update), so the admin lyrics tab can show which playlist songs still need lyrics added and open the edit modalbox with the existing lyrics already prefilled.",
    request: z.object({ authToken: authTokenSchema }),
    response: z.object({
      entries: z.array(
        z.object({
          videoId: z.string(),
          title: z.string(),
          artist: z.string(),
          text: z.string(),
          lineCount: z.number(),
          updatedAt: z.number(),
        }),
      ),
      deletedVideoIds: z.array(z.string()),
    }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.songLyrics)
        .orderBy(desc(schema.songLyrics.updatedAt));
      return {
        entries: rows
          .filter((row) => row.lyricsText.trim())
          .map((row) => ({
            videoId: row.videoId,
            title: row.title,
            artist: row.artist,
            text: row.lyricsText,
            lineCount: row.lyricsText.split(/\r?\n/).filter((l) => l.trim()).length,
            updatedAt: row.updatedAt.getTime(),
          })),
        deletedVideoIds: rows
          .filter((row) => !row.lyricsText.trim())
          .map((row) => row.videoId),
      };
    },
  }),

  adminSaveSongLyrics: defineAction({
    description:
      "Admin only: adds the lyrics of a playlist song that has none yet, or replaces the existing lyrics when editing. The text is stored as entered, together with the annotation the app computed at save time with its preloaded offline jyutping-transcription and translation modules (characters, jyutping with superscript tones, translation, teacher's notes, vocabulary, in English, French and Chinese) — AI is never used for lyrics. annotated=false means the offline annotation is incomplete (lines outside the preloaded dictionary) or was not supplied; the client still fills gaps offline at display.",
    request: z.object({
      authToken: authTokenSchema,
      videoId: z.string().trim().min(6).max(20),
      title: z.string().trim().max(200).default(""),
      artist: z.string().trim().max(200).default(""),
      text: z.string().trim().min(2).max(6000),
      lang: z.enum(["en", "fr", "zh"]).default("fr"),
      // Annotation computed in the app by the offline jyutping /
      // translation modules at save time (one per interface
      // language). Optional only so older clients can still save the
      // text; display then fills the annotation offline.
      annotations: z
        .object({
          en: lyricsAnnotationSchema.optional(),
          fr: lyricsAnnotationSchema.optional(),
          zh: lyricsAnnotationSchema.optional(),
        })
        .optional(),
    }),
    response: z.object({ ok: z.boolean(), created: z.boolean(), annotated: z.boolean() }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      const [existing] = await db
        .select({ videoId: schema.songLyrics.videoId })
        .from(schema.songLyrics)
        .where(eq(schema.songLyrics.videoId, args.videoId))
        .limit(1);
      /* Text and offline annotation are stored in ONE write: the
         app computed the annotation with its preloaded jyutping /
         translation modules before sending, so the save is instant
         and never waits on (or fails with) an AI generation. Fresh
         text replaces annotations in every language. */
      const now = new Date();
      const annotationJson: Partial<Record<string, LyricsAnnotation>> = {};
      for (const l of ["en", "fr", "zh"] as const) {
        const a = args.annotations?.[l];
        if (a?.lines?.length) annotationJson[l] = a;
      }
      const values = {
        videoId: args.videoId,
        title: args.title,
        artist: args.artist,
        lyricsText: args.text,
        annotationJson: JSON.stringify(annotationJson),
        updatedAt: now,
      };
      await db
        .insert(schema.songLyrics)
        .values({ ...values, createdAt: now })
        .onConflictDoUpdate({ target: schema.songLyrics.videoId, set: values });
      return {
        ok: true,
        created: !existing,
        annotated: lyricsAnnotationComplete(annotationJson[args.lang]),
      };
    },
  }),

  adminDeleteSongLyrics: defineAction({
    description:
      "Admin only: deletes the saved lyrics of a playlist song; learners then see that no lyrics have been added for it yet. A tombstone row (empty text) is kept so the deletion is distinguishable from a copy of the app that simply has no row yet, and the bundled lyrics snapshot does not resurrect deleted lyrics.",
    request: z.object({
      authToken: authTokenSchema,
      videoId: z.string().trim().min(6).max(20),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      const now = new Date();
      await db
        .insert(schema.songLyrics)
        .values({
          videoId: args.videoId,
          title: "",
          artist: "",
          lyricsText: "",
          annotationJson: "{}",
          createdAt: now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: schema.songLyrics.videoId,
          set: { lyricsText: "", updatedAt: now },
        });
      return { ok: true };
    },
  }),

  getModuleSettings: defineAction({
    description:
      "Returns the administrator's offline-package settings (which installed language packages/modules are enabled and how they are tuned: course data, to-jyutping with literary-reading priority for lyrics, cc-cedict, expression table, improved offline translation pipeline with its low-confidence threshold, post-processing, word-by-word fallback, Canton/Hong Kong teacher notes) plus the administrator-added Canton/Hong Kong cultural notes. Read-only for learners; only the admin can change them.",
    request: z.object({}),
    response: z.object({
      settings: moduleSettingsSchema,
      culturalNotes: z.array(culturalNoteSchema),
    }),
    async handler(ctx) {
      return {
        settings: await loadModuleSettings(ctx),
        culturalNotes: await loadCulturalNotes(ctx),
      };
    },
  }),

  adminSaveModuleSettings: defineAction({
    description:
      "Admin only: saves the offline-package settings from Admin → Packages (enable/disable and tune each installed package/module). The settings apply to everyone: lyrics annotation generation and display, the Tools dictionaries, and the Canton/Hong Kong teacher notes.",
    request: z.object({
      authToken: authTokenSchema,
      settings: moduleSettingsSchema,
    }),
    response: z.object({ ok: z.boolean(), settings: moduleSettingsSchema }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const settings = normalizeModuleSettings(args.settings);
      await saveModuleSettings(ctx, settings);
      return { ok: true, settings };
    },
  }),

  adminResetModuleSettings: defineAction({
    description:
      "Admin only: resets the offline-package settings to their defaults (every installed package enabled, literary jyutping first for lyrics, improved offline translation on with a 55% low-confidence threshold).",
    request: z.object({ authToken: authTokenSchema }),
    response: z.object({ ok: z.boolean(), settings: moduleSettingsSchema }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      await saveModuleSettings(ctx, DEFAULT_MODULE_SETTINGS);
      return { ok: true, settings: DEFAULT_MODULE_SETTINGS };
    },
  }),

  adminSaveCulturalNote: defineAction({
    description:
      "Admin only: adds or edits a cultural note for Canton (Guangzhou), Hong Kong, or both, shown in the lesson teacher's notes (attached to one lesson, or global when lesson=-1). The note is stored in the language it was written in and shown as written.",
    request: z.object({
      authToken: authTokenSchema,
      id: z.string().max(64).optional(),
      region: z.enum(["canton", "hk", "both"]),
      lesson: z.number().int().min(-1).max(200).default(-1),
      lang: z.enum(["en", "fr", "zh"]).default("en"),
      title: z.string().trim().max(200).default(""),
      text: z.string().trim().min(1).max(2000),
    }),
    response: z.object({ ok: z.boolean(), culturalNotes: z.array(culturalNoteSchema) }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const notes = await loadCulturalNotes(ctx);
      const id = args.id && args.id.trim() ? args.id.trim() : randomHex(8);
      const existing = notes.find((n) => n.id === id);
      const note: CulturalNote = {
        id,
        region: args.region,
        lesson: args.lesson,
        lang: args.lang,
        title: args.title,
        text: args.text,
        createdAt: existing ? existing.createdAt : Date.now(),
      };
      const next = existing
        ? notes.map((n) => (n.id === id ? note : n))
        : [...notes, note];
      await saveCulturalNotes(ctx, next);
      return { ok: true, culturalNotes: next };
    },
  }),

  adminDeleteCulturalNote: defineAction({
    description:
      "Admin only: deletes an administrator-added Canton/Hong Kong cultural note from the lesson teacher's notes.",
    request: z.object({
      authToken: authTokenSchema,
      id: z.string().min(1).max(64),
    }),
    response: z.object({ ok: z.boolean(), culturalNotes: z.array(culturalNoteSchema) }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const notes = (await loadCulturalNotes(ctx)).filter((n) => n.id !== args.id);
      await saveCulturalNotes(ctx, notes);
      return { ok: true, culturalNotes: notes };
    },
  }),

  adminGetSongLyrics: defineAction({
    description:
      "Admin only: returns a playlist song's saved lyrics together with the full stored annotation in English, French and Chinese (per-line characters, jyutping transcription, translation, teacher's note with its Canton/Hong Kong region, confidence, and key vocabulary), so the lyrics editor opens with the existing lyrics, transcription and translation already integrated and editable. exists=false when no lyrics are saved yet.",
    request: z.object({
      authToken: authTokenSchema,
      videoId: z.string().trim().min(6).max(20),
    }),
    response: z.object({
      exists: z.boolean(),
      deleted: z.boolean(),
      title: z.string(),
      artist: z.string(),
      text: z.string(),
      annotations: z.object({
        en: lyricsAnnotationSchema.optional(),
        fr: lyricsAnnotationSchema.optional(),
        zh: lyricsAnnotationSchema.optional(),
      }),
    }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(schema.songLyrics)
        .where(eq(schema.songLyrics.videoId, args.videoId))
        .limit(1);
      if (!row) {
        return { exists: false, deleted: false, title: "", artist: "", text: "", annotations: {} };
      }
      if (!row.lyricsText.trim()) {
        return { exists: false, deleted: true, title: row.title, artist: row.artist, text: "", annotations: {} };
      }
      const stored = parseJson<Partial<Record<string, unknown>>>(
        row.annotationJson,
        {},
      );
      return {
        exists: true,
        deleted: false,
        title: row.title,
        artist: row.artist,
        text: row.lyricsText,
        annotations: {
          en: sanitizeLyricsAnnotation(stored.en),
          fr: sanitizeLyricsAnnotation(stored.fr),
          zh: sanitizeLyricsAnnotation(stored.zh),
        },
      };
    },
  }),

  adminExportBackup: defineAction({
    description:
      "Admin only: exports a selective backup of the app — only the sections chosen in `sections` (lessons, vocabulary, playlist, lyrics, extra settings/cultural notes, users) are included, the rest are omitted entirely. The lyrics section carries each song in full: videoId/title/artist metadata, original lyrics text, and the complete stored annotation per language (EN/FR/中文 per-line characters, jyutping transcription, translation, teacher note with Canton/Hong Kong region, confidence/path/manual-edit flags, and associated vocabulary). The user accounts section (learner profiles with personal information, password hashes, roles and saved progress, plus the admin account, contact messages, duels and friendships) is included for a super-admin only: a plain admin's export carries no account credentials or personal information. No API keys are ever exported. Keep the file private. The client merges in the built-in lessons, vocabulary and playlist snapshot for the chosen sections before downloading the JSON file.",
    request: z.object({
      authToken: authTokenSchema,
      sections: backupSectionsSchema.default({
        lessons: true,
        vocabulary: true,
        playlist: true,
        lyrics: true,
        extra: true,
        users: true,
      }),
    }),
    response: z.object({
      backup: z.record(z.string(), z.unknown()),
      counts: backupCountsSchema,
    }),
    async handler(ctx, args) {
      const actor = await requireAdmin(ctx, args.authToken);
      const sections = args.sections;
      if (!Object.values(sections).some(Boolean))
        throw new Error("Choose at least one section to back up.");
      const includeUsers = sections.users && actorIsSuperAdmin(actor);
      const db = ctx.db<typeof schema>();
      const [
        books,
        volumes,
        lessons,
        vocabOverrides,
        lyrics,
        playlistRow,
        profileRows,
        adminRow,
        stateRows,
        contactRows,
        duelRows,
        friendshipRows,
      ] = await Promise.all([
        db.select().from(schema.catalogBooks),
        db.select().from(schema.catalogVolumes),
        db.select().from(schema.catalogLessons),
        db.select().from(schema.vocabOverrides),
        db.select().from(schema.songLyrics),
        db
          .select()
          .from(schema.appSettings)
          .where(eq(schema.appSettings.key, "playlist_tracks_v5"))
          .limit(1),
        db.select().from(schema.profiles),
        loadAdminAccount(ctx),
        db.select().from(schema.learnerState),
        db
          .select()
          .from(schema.contactMessages)
          .orderBy(desc(schema.contactMessages.createdAt)),
        db
          .select()
          .from(schema.duels)
          .orderBy(desc(schema.duels.createdAt)),
        db
          .select()
          .from(schema.friendships)
          .orderBy(desc(schema.friendships.createdAt)),
      ]);
      const stateByKey = new Map(stateRows.map((r) => [r.viewerKey, r]));
      const exportedUsers = !includeUsers
        ? []
        : await Promise.all(
        profileRows.map(async (profile) => {
          const pub = await publicProfile(ctx, profile);
          const row = stateByKey.get(`profile:${profile.id}`);
          return {
            id: profile.id,
            username: profile.username,
            passwordHash: profile.passwordHash,
            gender: pub.gender,
            birthDate: pub.birthDate,
            nationality: pub.nationality,
            email: pub.email,
            avatar: profile.avatar,
            isAdmin: profile.isAdmin === 1 || profile.isSuperAdmin === 1,
            isSuperAdmin: profile.isSuperAdmin === 1,
            createdAt: profile.createdAt.toISOString(),
            lastLoginAt: pub.lastLoginAt,
            state: row ? parseStateRow(row) : null,
          };
        }),
          );
      let playlistTracks: PlaylistTrack[] = [];
      if (playlistRow[0]) {
        try {
          const parsed = JSON.parse(playlistRow[0].value) as {
            tracks?: PlaylistTrack[];
          };
          if (Array.isArray(parsed.tracks)) playlistTracks = parsed.tracks;
        } catch {
          playlistTracks = [];
        }
      }
      const backup: Record<string, unknown> = {
        format: "my-cantonese-materials-backup",
        version: 1,
        exportedAt: new Date().toISOString(),
        app: "My Cantonese Materials",
        note: "Selective backup: only the sections listed in `sections` are included. The users section contains personal information and password hashes — keep this file private. No API keys are ever exported.",
        sections: Object.entries(sections)
          .filter(([, chosen]) => chosen)
          .map(([name]) => name),
        content: {
          books: !sections.lessons ? [] : books.map((b) => ({
            slot: b.slot,
            title: b.title,
            meta: b.meta,
            deleted: b.deleted === 1,
          })),
          volumes: !sections.lessons ? [] : volumes.map((v) => ({
            bookSlot: v.bookSlot,
            vol: v.vol,
            label: v.label,
            deleted: v.deleted === 1,
          })),
          lessons: !sections.lessons ? [] : lessons.map((l) => ({
            slot: l.slot,
            bookSlot: l.bookSlot,
            vol: l.vol,
            n: l.n,
            titleZh: l.titleZh,
            titleEn: l.titleEn,
            body: parseJson<unknown[][]>(l.bodyJson, []),
            deleted: l.deleted === 1,
            overlay: true,
          })),
          vocabulary: !sections.vocabulary ? [] : vocabOverrides.map((v) => ({
            origChars: v.origChars,
            origJyut: v.origJyut,
            chars: v.chars,
            jyut: v.jyut,
            meanings: v.meaning ? v.meaning.split(/\s*;\s*/).filter(Boolean) : [],
            cats: v.cat ? v.cat.split(/\s*,\s*/).filter(Boolean) : [],
            cefr: v.cefr,
            deleted: v.deleted === 1,
            modified: true,
          })),
          playlist: {
            id: PLAYLIST_ID,
            tracks: !sections.playlist ? [] : playlistTracks.map((tr) => ({
              videoId: tr.videoId,
              title: tr.title,
              artist: tr.artist,
              album: tr.album,
              year: tr.year,
            })),
          },
          lyrics: !sections.lyrics ? [] : lyrics
            .filter((row) => row.lyricsText.trim())
            .map((row) => ({
            videoId: row.videoId,
            title: row.title,
            artist: row.artist,
            text: row.lyricsText,
            annotations: parseJson<Record<string, unknown>>(row.annotationJson, {}),
              createdAt: row.createdAt.toISOString(),
              updatedAt: row.updatedAt.toISOString(),
            })),
          /* Deletion tombstones travel with the backup too
             (2027-01-02): restoring must reproduce "these lyrics
             were deleted", not resurrect them from the bundled
             snapshot. Additive field — older backup files without
             it still restore exactly as before. */
          deletedLyrics: !sections.lyrics ? [] : lyrics
            .filter((row) => !row.lyricsText.trim())
            .map((row) => row.videoId),
        },
        extra: sections.extra
          ? {
              settings: {
                moduleSettings: await loadModuleSettings(ctx),
              },
              culturalNotes: await loadCulturalNotes(ctx),
            }
          : { settings: {}, culturalNotes: [] },
        users: {
          profiles: includeUsers ? exportedUsers : [],
          admin: includeUsers && adminRow
            ? {
                passwordHash: adminRow.passwordHash,
                isDefault: adminRow.isDefault === 1,
                email: await decryptField(ctx, adminRow.email),
              }
            : null,
          contactMessages: !sections.users ? [] : await Promise.all(
            contactRows.map(async (row) => ({
              id: row.id,
              profileId: row.profileId,
              username: row.username,
              email: await decryptField(ctx, row.email),
              subject: await decryptField(ctx, row.subject),
              body: await decryptField(ctx, row.body),
              isRead: row.isRead === 1,
              createdAt: row.createdAt.toISOString(),
              readAt: row.readAt ? row.readAt.toISOString() : null,
            })),
          ),
          duels: !sections.users ? [] : duelRows.map((row) => ({
            id: row.id,
            challengerId: row.challengerId,
            opponentId: row.opponentId,
            seed: row.seed,
            status: row.status,
            challengerScore: row.challengerScore,
            challengerTimeMs: row.challengerTimeMs,
            opponentScore: row.opponentScore,
            opponentTimeMs: row.opponentTimeMs,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
          })),
          friendships: !sections.users ? [] : friendshipRows.map((row) => ({
            id: row.id,
            requesterId: row.requesterId,
            addresseeId: row.addresseeId,
            status: row.status,
            createdAt: row.createdAt.toISOString(),
            updatedAt: row.updatedAt.toISOString(),
            respondedAt: row.respondedAt
              ? row.respondedAt.toISOString()
              : null,
          })),
        },
      };
      return {
        backup,
        counts: {
          books: sections.lessons ? books.length : 0,
          volumes: sections.lessons ? volumes.length : 0,
          lessons: sections.lessons ? lessons.length : 0,
          vocabulary: sections.vocabulary ? vocabOverrides.length : 0,
          playlistTracks: sections.playlist ? playlistTracks.length : 0,
          lyrics: sections.lyrics
            ? lyrics.filter((row) => row.lyricsText.trim()).length
            : 0,
          users: includeUsers ? exportedUsers.length : 0,
        },
      };
    },
  }),

  adminImportBackup: defineAction({
    description:
      "Admin only: restores a backup file previously exported from this app (lessons, vocabulary, playlist, lyrics with their jyutping transcriptions, EN/FR/中文 translations, teacher notes, associated vocabulary and manual admin edits, module settings, cultural notes, contact messages and duels) — lyrics annotations are re-imported verbatim in both merge and replace mode. The user accounts section (accounts, roles, password hashes, progress) is restored for a super-admin only — for a plain admin it is skipped with a warning, since only a super-admin may delete or re-role accounts. Mode merge upserts what the file contains and keeps everything else; mode replace first deletes the selected sections' current data (for users: every learner account, never the admin account itself).",
    request: z.object({
      authToken: authTokenSchema,
      mode: z.enum(["merge", "replace"]).default("merge"),
      sections: backupSectionsSchema.default({
        lessons: true,
        vocabulary: true,
        playlist: true,
        lyrics: true,
        extra: true,
        users: true,
      }),
      backup: z.record(z.string(), z.unknown()),
    }),
    response: z.object({
      ok: z.boolean(),
      mode: z.string(),
      counts: backupCountsSchema,
      warnings: z.array(z.string()),
    }),
    async handler(ctx, args) {
      const actor = await requireAdmin(ctx, args.authToken);
      const backup = args.backup;
      if (backup.format !== "my-cantonese-materials-backup")
        throw new Error("This file is not a My Cantonese Materials backup.");
      if (backupNum(backup.version, 0) !== 1)
        throw new Error("Unsupported backup version.");
      const content = backupRecord(backup.content);
      const extra = backupRecord(backup.extra);
      const booksIn = backupArray(content.books).slice(0, 1000);
      const volumesIn = backupArray(content.volumes).slice(0, 5000);
      const lessonsIn = backupArray(content.lessons).slice(0, 5000);
      const vocabIn = backupArray(content.vocabulary).slice(0, 30000);
      const playlistIn = backupArray(backupRecord(content.playlist).tracks).slice(0, 10000);
      const lyricsIn = backupArray(content.lyrics).slice(0, 5000);
      const usersIn = backupArray(backupRecord(backup.users).profiles).slice(0, 10000);
      const messagesIn = backupArray(
        backupRecord(backup.users).contactMessages,
      ).slice(0, 10000);
      const duelsIn = backupArray(backupRecord(backup.users).duels).slice(
        0,
        10000,
      );
      const friendshipsIn = backupArray(
        backupRecord(backup.users).friendships,
      ).slice(0, 10000);
      /* Backup profile id -> account id in this copy (merge restore
         may keep an existing account under a different id). */
      const restoredProfileIds = new Map<string, string>([
        ["admin", "admin"],
      ]);
      const warnings: string[] = [];
      const counts = {
        books: 0,
        volumes: 0,
        lessons: 0,
        vocabulary: 0,
        playlistTracks: 0,
        lyrics: 0,
        users: 0,
      };
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const restoreUsers = args.sections.users && actorIsSuperAdmin(actor);
      if (args.sections.users && !restoreUsers)
        warnings.push(
          "User accounts section skipped: super-admin only (a plain admin cannot delete or re-role accounts).",
        );

      if (args.sections.lessons) {
        if (args.mode === "replace") {
          await db.delete(schema.catalogLessons);
          await db.delete(schema.catalogVolumes);
          await db.delete(schema.catalogBooks);
        }
        for (const b of booksIn) {
          const slot = Math.trunc(backupNum(b.slot, -1));
          const title = backupStr(b.title, 120).trim();
          if (slot < 0 || slot > 500 || !title) continue;
          const values = {
            slot,
            title,
            meta: backupStr(b.meta, 300),
            deleted: b.deleted === true && slot >= 2 ? 1 : 0,
            updatedAt: now,
          };
          await db
            .insert(schema.catalogBooks)
            .values(values)
            .onConflictDoUpdate({ target: schema.catalogBooks.slot, set: values });
          counts.books++;
        }
        for (const v of volumesIn) {
          const bookSlot = Math.trunc(backupNum(v.bookSlot, -1));
          const vol = Math.trunc(backupNum(v.vol, 0));
          if (bookSlot < 0 || bookSlot > 500 || vol < 1 || vol > 99) continue;
          const values = {
            bookSlot,
            vol,
            label: backupStr(v.label, 120),
            deleted: v.deleted === true ? 1 : 0,
            updatedAt: now,
          };
          await db
            .insert(schema.catalogVolumes)
            .values(values)
            .onConflictDoUpdate({
              target: [schema.catalogVolumes.bookSlot, schema.catalogVolumes.vol],
              set: values,
            });
          counts.volumes++;
        }
        for (const l of lessonsIn) {
          const slot = Math.trunc(backupNum(l.slot, -1));
          const titleZh = backupStr(l.titleZh, 200).trim();
          const bodyParsed = lessonBodySchema.safeParse(l.body);
          if (slot < 0 || slot > 5000 || !titleZh || !bodyParsed.success) {
            warnings.push(`Lesson slot ${slot} skipped (invalid).`);
            continue;
          }
          try {
            validateLessonBody(bodyParsed.data);
          } catch {
            warnings.push(`Lesson "${titleZh}" skipped (invalid content).`);
            continue;
          }
          const values = {
            slot,
            bookSlot: Math.min(500, Math.max(0, Math.trunc(backupNum(l.bookSlot, 0)))),
            vol: Math.min(99, Math.max(1, Math.trunc(backupNum(l.vol, 1)))),
            n: Math.min(999, Math.max(1, Math.trunc(backupNum(l.n, 1)))),
            titleZh,
            titleEn: backupStr(l.titleEn, 300),
            bodyJson: JSON.stringify(bodyParsed.data),
            deleted: l.deleted === true ? 1 : 0,
            updatedAt: now,
          };
          await db
            .insert(schema.catalogLessons)
            .values(values)
            .onConflictDoUpdate({ target: schema.catalogLessons.slot, set: values });
          counts.lessons++;
        }
      }

      if (args.sections.vocabulary) {
        if (args.mode === "replace") await db.delete(schema.vocabOverrides);
        for (const entry of vocabIn) {
          const origChars = backupStr(entry.origChars, 200) || backupStr(entry.chars, 200);
          const origJyut = backupStr(entry.origJyut, 300);
          if (!origChars) continue;
          const modified = entry.modified === true || entry.deleted === true;
          if (!modified) {
            /* Unmodified in the backup: make sure no quick edit hides
               or changes it here either (merge restore is exact). */
            if (args.mode === "merge")
              await db
                .delete(schema.vocabOverrides)
                .where(
                  and(
                    eq(schema.vocabOverrides.origChars, origChars),
                    eq(schema.vocabOverrides.origJyut, origJyut),
                  ),
                );
            counts.vocabulary++;
            continue;
          }
          const meanings = Array.isArray(entry.meanings)
            ? entry.meanings.filter((x): x is string => typeof x === "string")
            : [];
          const cats = Array.isArray(entry.cats)
            ? entry.cats.filter((x): x is string => typeof x === "string")
            : [];
          const cefr = backupStr(entry.cefr, 2);
          const values = {
            origChars,
            origJyut,
            chars: backupStr(entry.chars, 200) || origChars,
            jyut: backupStr(entry.jyut, 300),
            meaning: (meanings.join("; ") || backupStr(entry.meaning, 1000)).slice(0, 1000),
            cat: (cats.join(",") || backupStr(entry.cat, 60)).toUpperCase().slice(0, 60),
            cefr: ["A1", "A2", "B1", "B2", "C1", "C2"].includes(cefr) ? cefr : "",
            deleted: entry.deleted === true ? 1 : 0,
            updatedAt: now,
          };
          await db
            .insert(schema.vocabOverrides)
            .values(values)
            .onConflictDoUpdate({
              target: [schema.vocabOverrides.origChars, schema.vocabOverrides.origJyut],
              set: values,
            });
          counts.vocabulary++;
        }
      }

      if (args.sections.playlist && playlistIn.length) {
        const tracks = playlistIn
          .map((tr) => ({
            videoId: backupStr(tr.videoId, 20).trim(),
            title: backupStr(tr.title, 300).trim(),
            artist: backupStr(tr.artist, 300),
            album: backupStr(tr.album, 300),
            year: backupStr(tr.year, 20),
          }))
          .filter((tr) => tr.videoId.length >= 6 && tr.title);
        if (tracks.length) {
          const values = {
            key: "playlist_tracks_v5",
            value: JSON.stringify({ at: Date.now(), tracks }),
            updatedAt: now,
          };
          await db
            .insert(schema.appSettings)
            .values(values)
            .onConflictDoUpdate({ target: schema.appSettings.key, set: values });
          counts.playlistTracks = tracks.length;
        }
      }

      if (args.sections.lyrics) {
        const validLyrics = lyricsIn.filter((song) => {
          const videoId = backupStr(song.videoId, 20).trim();
          const text = backupStr(song.text, 6000).trim();
          return videoId.length >= 6 && text.length >= 2;
        });
        /* Anti-wipe guard (2027-01-02): a "replace" restore whose
           file carries no usable lyrics (wrong file, lyrics section
           exported empty…) must never delete the lyrics already
           stored — that is exactly how a restore can look like an
           erasure. Skip the section and say so instead. */
        let skipLyrics = false;
        if (args.mode === "replace" && !validLyrics.length) {
          const existing = await db
            .select({ text: schema.songLyrics.lyricsText })
            .from(schema.songLyrics);
          if (existing.some((row) => row.text.trim())) {
            skipLyrics = true;
            warnings.push(
              "Lyrics section skipped: the file contains no lyrics, so the lyrics already stored were kept instead of being replaced by nothing.",
            );
          }
        }
        if (!skipLyrics) {
          if (args.mode === "replace") await db.delete(schema.songLyrics);
          for (const song of validLyrics) {
            const videoId = backupStr(song.videoId, 20).trim();
            const text = backupStr(song.text, 6000).trim();
            const values = {
              videoId,
              title: backupStr(song.title, 200),
              artist: backupStr(song.artist, 200),
              lyricsText: text,
              annotationJson: JSON.stringify(backupRecord(song.annotations)),
              updatedAt: backupDate(song.updatedAt) ?? now,
            };
            await db
              .insert(schema.songLyrics)
              .values({ ...values, createdAt: backupDate(song.createdAt) ?? now })
              .onConflictDoUpdate({ target: schema.songLyrics.videoId, set: values });
            counts.lyrics++;
          }
          /* Deletion tombstones from the backup (additive field;
             absent in older files): reproduce the deletions so the
             bundled snapshot does not resurrect deleted lyrics.
             A song restored with text above always wins. */
          const restoredIds = new Set(
            validLyrics.map((song) => backupStr(song.videoId, 20).trim()),
          );
          const deletedIn = Array.isArray(content.deletedLyrics)
            ? content.deletedLyrics
            : [];
          for (const rawId of deletedIn.slice(0, 5000)) {
            const videoId =
              typeof rawId === "string" ? rawId.trim().slice(0, 20) : "";
            if (videoId.length < 6 || restoredIds.has(videoId)) continue;
            await db
              .insert(schema.songLyrics)
              .values({
                videoId,
                title: "",
                artist: "",
                lyricsText: "",
                annotationJson: "{}",
                createdAt: now,
                updatedAt: now,
              })
              .onConflictDoUpdate({
                target: schema.songLyrics.videoId,
                set: { lyricsText: "", annotationJson: "{}", updatedAt: now },
              });
          }
        }
      }

      if (args.sections.extra) {
        const settings = backupRecord(extra.settings);
        if (settings.moduleSettings) {
          await saveModuleSettings(
            ctx,
            normalizeModuleSettings(settings.moduleSettings),
          );
        }
        const culturalNotesIn = backupArray(extra.culturalNotes).slice(0, 200);
        if (culturalNotesIn.length) {
          const restored = culturalNotesIn
            .map((note) => culturalNoteSchema.safeParse(note))
            .filter((r): r is { success: true; data: CulturalNote } => r.success)
            .map((r) => r.data);
          if (restored.length) {
            const current = args.mode === "replace" ? [] : await loadCulturalNotes(ctx);
            const byId = new Map(current.map((n) => [n.id, n]));
            for (const note of restored) byId.set(note.id, note);
            await saveCulturalNotes(ctx, [...byId.values()]);
          }
        }
      }

      if (restoreUsers && usersIn.length) {
        if (args.mode === "replace") {
          await db.delete(schema.duels);
          await db.delete(schema.friendships);
          await db.delete(schema.passwordResetRequests);
          const existing = await db
            .select({ id: schema.profiles.id })
            .from(schema.profiles);
          for (const row of existing)
            await db
              .delete(schema.learnerState)
              .where(eq(schema.learnerState.viewerKey, `profile:${row.id}`));
          await db.delete(schema.profiles);
        }
        for (const entry of usersIn) {
          const username = normalizeUsername(backupStr(entry.username, 40));
          const usernameKey = usernameKeyOf(username);
          const passwordHash = backupStr(entry.passwordHash, 500);
          if (!username || usernameKey === "admin" || !passwordHash.startsWith("pbkdf2$"))
            continue;
          const email = normalizeEmail(backupStr(entry.email, 200));
          const emailKey = email ? await sha256Hex(email) : "";
          const [byName] = await db
            .select()
            .from(schema.profiles)
            .where(eq(schema.profiles.usernameKey, usernameKey))
            .limit(1);
          if (emailKey) {
            const [byEmail] = await db
              .select({ id: schema.profiles.id })
              .from(schema.profiles)
              .where(eq(schema.profiles.emailKey, emailKey))
              .limit(1);
            if (byEmail && (!byName || byEmail.id !== byName.id)) {
              warnings.push(
                `User "${username}" skipped (email already used by another account).`,
              );
              continue;
            }
          }
          const id =
            byName?.id ??
            (backupStr(entry.id, 100) || randomHex(16));
          const values = {
            id,
            username,
            usernameKey,
            passwordHash,
            gender: await encryptField(ctx, backupStr(entry.gender, 40)),
            birthDate: await encryptField(ctx, backupStr(entry.birthDate, 10)),
            nationality: await encryptField(ctx, backupStr(entry.nationality, 80)),
            email: await encryptField(ctx, email),
            emailKey,
            avatar: Math.min(15, Math.max(-1, Math.trunc(backupNum(entry.avatar, -1)))),
            isAdmin:
              entry.isAdmin === true || entry.isSuperAdmin === true ? 1 : 0,
            isSuperAdmin: entry.isSuperAdmin === true ? 1 : 0,
            sessionTokenHash: "",
            sessionExpiresAt: null,
            failedAttempts: 0,
            lockedUntil: null,
            createdAt: backupDate(entry.createdAt) ?? now,
            updatedAt: now,
            lastLoginAt: backupDate(entry.lastLoginAt),
          };
          await db
            .insert(schema.profiles)
            .values(values)
            .onConflictDoUpdate({ target: schema.profiles.id, set: values });
          const stateParsed = stateSchema.safeParse(entry.state);
          if (stateParsed.success)
            await storeState(ctx, `profile:${id}`, stateParsed.data);
          const backupId = backupStr(entry.id, 100);
          if (backupId) restoredProfileIds.set(backupId, id);
          counts.users++;
        }
        const adminIn = backupRecord(backupRecord(backup.users).admin);
        const adminHash = backupStr(adminIn.passwordHash, 500);
        if (adminHash.startsWith("pbkdf2$")) {
          await ensureAdminAccount(ctx, true);
          await db
            .update(schema.adminAccount)
            .set({
              passwordHash: adminHash,
              isDefault: adminIn.isDefault === true ? 1 : 0,
              email: await encryptField(
                ctx,
                normalizeEmail(backupStr(adminIn.email, 200)),
              ),
              sessionTokenHash: "",
              sessionExpiresAt: null,
              failedAttempts: 0,
              lockedUntil: null,
              updatedAt: now,
            })
            .where(eq(schema.adminAccount.id, 1));
        }
      }

      if (args.sections.users && messagesIn.length) {
        if (args.mode === "replace")
          await db.delete(schema.contactMessages);
        for (const entry of messagesIn) {
          const username = normalizeUsername(backupStr(entry.username, 40));
          const body = backupStr(entry.body, 4000).trim();
          if (!username || !body) continue;
          const subject = backupStr(entry.subject, 160).trim();
          const values = {
            id: backupStr(entry.id, 100) || randomHex(16),
            profileId: backupStr(entry.profileId, 100),
            username,
            email: await encryptField(
              ctx,
              normalizeEmail(backupStr(entry.email, 200)),
            ),
            subject: await encryptField(ctx, subject),
            body: await encryptField(ctx, body),
            contentHash: await sha256Hex(`${subject}\n${body}`),
            isRead: entry.isRead === true ? 1 : 0,
            createdAt: backupDate(entry.createdAt) ?? now,
            readAt: backupDate(entry.readAt),
          };
          await db
            .insert(schema.contactMessages)
            .values(values)
            .onConflictDoUpdate({
              target: schema.contactMessages.id,
              set: values,
            });
        }
      }

      if (args.sections.users && duelsIn.length) {
        if (args.mode === "replace" && !usersIn.length)
          await db.delete(schema.duels);
        /* Accounts already in this copy keep their own id. */
        const existingProfiles = await db
          .select({ id: schema.profiles.id })
          .from(schema.profiles);
        for (const profile of existingProfiles)
          if (!restoredProfileIds.has(profile.id))
            restoredProfileIds.set(profile.id, profile.id);
        const validScore = (value: unknown): number | null =>
          typeof value === "number" &&
          Number.isInteger(value) &&
          value >= 0 &&
          value <= 10
            ? value
            : null;
        const validTime = (value: unknown): number | null =>
          typeof value === "number" &&
          Number.isInteger(value) &&
          value >= 0 &&
          value <= 3_600_000
            ? value
            : null;
        for (const entry of duelsIn) {
          const challengerId = restoredProfileIds.get(
            backupStr(entry.challengerId, 100),
          );
          const opponentId = restoredProfileIds.get(
            backupStr(entry.opponentId, 100),
          );
          if (!challengerId || !opponentId || challengerId === opponentId)
            continue;
          const challengerScore = validScore(entry.challengerScore);
          const challengerTimeMs = validTime(entry.challengerTimeMs);
          const opponentScore = validScore(entry.opponentScore);
          const opponentTimeMs = validTime(entry.opponentTimeMs);
          if (
            (challengerScore === null) !== (challengerTimeMs === null) ||
            (opponentScore === null) !== (opponentTimeMs === null)
          )
            continue;
          const status = backupStr(entry.status, 20);
          const values = {
            id: backupStr(entry.id, 100) || randomHex(16),
            challengerId,
            opponentId,
            seed: Math.trunc(backupNum(entry.seed, 1)) >>> 0,
            status: ["open", "declined", "cancelled"].includes(status)
              ? status
              : "open",
            challengerScore,
            challengerTimeMs,
            opponentScore,
            opponentTimeMs,
            createdAt: backupDate(entry.createdAt) ?? now,
            updatedAt: backupDate(entry.updatedAt) ?? now,
          };
          await db
            .insert(schema.duels)
            .values(values)
            .onConflictDoUpdate({ target: schema.duels.id, set: values });
        }
      }

      if (args.sections.users && friendshipsIn.length) {
        if (args.mode === "replace" && !usersIn.length)
          await db.delete(schema.friendships);
        const existingProfiles = await db
          .select({ id: schema.profiles.id })
          .from(schema.profiles);
        for (const profile of existingProfiles)
          if (!restoredProfileIds.has(profile.id))
            restoredProfileIds.set(profile.id, profile.id);
        for (const entry of friendshipsIn) {
          const requesterId = restoredProfileIds.get(
            backupStr(entry.requesterId, 100),
          );
          const addresseeId = restoredProfileIds.get(
            backupStr(entry.addresseeId, 100),
          );
          if (
            !requesterId ||
            !addresseeId ||
            requesterId === addresseeId ||
            requesterId === "admin" ||
            addresseeId === "admin"
          )
            continue;
          const status = backupStr(entry.status, 20);
          const values = {
            id: backupStr(entry.id, 100) || randomHex(16),
            requesterId,
            addresseeId,
            status: ["pending", "accepted", "declined"].includes(status)
              ? status
              : "pending",
            createdAt: backupDate(entry.createdAt) ?? now,
            updatedAt: backupDate(entry.updatedAt) ?? now,
            respondedAt: backupDate(entry.respondedAt),
          };
          await db
            .insert(schema.friendships)
            .values(values)
            .onConflictDoUpdate({
              target: schema.friendships.id,
              set: values,
            });
        }
      }

      return { ok: true, mode: args.mode, counts, warnings };
    },
  }),
  /* ================= User accounts (restored) ================= */

  getAuthChallenge: defineAction({
    description:
      "Issues a single-use anti-bot arithmetic question (10-minute expiry) required by registration and contact messages — sign-in has no anti-bot check.",
    request: z.object({}),
    response: z.object({
      challengeId: z.string(),
      question: z.string(),
    }),
    async handler(ctx) {
      return issueAuthChallenge(ctx);
    },
  }),

  registerProfile: defineAction({
    description:
      "Creates a learner account (username + password, gender, date of birth, nationality and email required, anti-bot check) and signs it in, optionally importing the current guest progress. Username and email are unique (case-insensitive); 'admin' is reserved for the administrator account.",
    request: z.object({
      username: z.string().trim().min(2).max(40),
      password: z.string().min(1).max(200),
      gender: z.string().trim().min(1).max(40),
      birthDate: z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/),
      nationality: z.string().trim().min(1).max(80),
      email: z.string().trim().min(3).max(200),
      avatar: z.number().int().min(-1).max(15).default(-1),
      challengeId: z.string().min(1).max(100),
      challengeAnswer: z.string().trim().min(1).max(20),
      importState: stateSchema.optional(),
    }),
    response: z.object({
      token: z.string(),
      user: publicUserSchema,
    }),
    async handler(ctx, args) {
      // Cheap format validation first: a typo must not consume the
      // single-use anti-bot challenge (the learner then re-answers
      // a question that was already right). The challenge is still
      // required before any account lookup or creation.
      const username = normalizeUsername(args.username);
      const usernameKey = usernameKeyOf(args.username);
      if (usernameKey === "admin")
        throw new Error(
          "The username “admin” is reserved for the administrator account.",
        );
      if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(username))
        throw new Error(
          "The username may only contain letters, digits, spaces, dots, dashes and underscores.",
        );
      const email = normalizeEmail(args.email);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        throw new Error("Enter a valid email address.");
      const birth = new Date(`${args.birthDate}T00:00:00Z`);
      if (
        Number.isNaN(birth.getTime()) ||
        birth.getTime() > Date.now() ||
        birth.getUTCFullYear() < 1900
      )
        throw new Error("Enter a valid date of birth.");
      validateNewPassword(args.password, username, false);
      await verifyAuthChallenge(ctx, args.challengeId, args.challengeAnswer);
      const db = ctx.db<typeof schema>();
      const [sameName] = await db
        .select({ id: schema.profiles.id })
        .from(schema.profiles)
        .where(eq(schema.profiles.usernameKey, usernameKey))
        .limit(1);
      if (sameName)
        throw new Error("This username is already taken; choose another one.");
      const emailKey = await sha256Hex(email);
      const [sameEmail] = await db
        .select({ id: schema.profiles.id })
        .from(schema.profiles)
        .where(eq(schema.profiles.emailKey, emailKey))
        .limit(1);
      if (sameEmail)
        throw new Error(
          "An account already uses this email address; sign in instead.",
        );
      const now = new Date();
      const profile: ProfileRow = {
        id: randomHex(16),
        username,
        usernameKey,
        passwordHash: await hashPassword(args.password),
        gender: await encryptField(ctx, args.gender.trim()),
        birthDate: await encryptField(ctx, args.birthDate),
        nationality: await encryptField(ctx, args.nationality.trim()),
        email: await encryptField(ctx, email),
        emailKey,
        avatar: args.avatar,
        isAdmin: 0,
        isSuperAdmin: 0,
        sessionTokenHash: "",
        sessionExpiresAt: null,
        failedAttempts: 0,
        lockedUntil: null,
        createdAt: now,
        updatedAt: now,
        lastLoginAt: null,
      };
      await db.insert(schema.profiles).values(profile);
      if (args.importState)
        await storeState(ctx, `profile:${profile.id}`, args.importState);
      const token = await startSession(ctx, "profile", profile.id);
      return { token, user: await publicProfile(ctx, profile) };
    },
  }),

  signIn: defineAction({
    description:
      "Signs in with username or email + password, case-insensitive (no anti-bot check at sign-in — registration only; failures return the same generic AUTH_INVALID_CREDENTIALS code whether the account exists or not, AUTH_LOCKED:<minutes> during the progressive lockout, and the client localises every auth error — raw technical errors are never shown): 'admin' (or the admin account's email) opens the administrator account (default password must be changed at first sign-in; from outside the owner's Muse the first-configuration code is also required while the default is active; a forgotten custom admin password is recovered with the default password plus a generated one-time recovery code — owner-generated in Muse or Cloudflare secret, 60-minute expiry, single use), any other username opens that learner profile with its individual progress. Failed attempts are slowed by the progressive lockout.",
    request: z.object({
      // Username OR email address (case-insensitive).
      username: z.string().trim().min(1).max(200),
      password: z.string().min(1).max(200),
      setupCode: z.string().trim().max(60).default(""),
    }),
    response: z.object({
      token: z.string(),
      user: publicUserSchema,
      isAdmin: z.boolean(),
      mustChangePassword: z.boolean(),
    }),
    async handler(ctx, args) {
      const identifier = args.username.trim();
      const usernameKey = usernameKeyOf(identifier);
      const db = ctx.db<typeof schema>();
      const generic = new Error("AUTH_INVALID_CREDENTIALS");
      /* Error log (Admin → Error logs): authentication failures are
         recorded with the failure kind and account kind only —
         never the typed identifier, password or setup code. */
      const logAuthFailure = (failureCode: string, account: string) =>
        recordErrorLog(ctx, {
          source: "auth",
          level: "warn",
          message: `Sign-in failed: ${failureCode}`,
          code: failureCode,
          action: "signIn",
          context: {
            account,
            identifierType: identifier.includes("@") ? "email" : "username",
          },
        });
      /* Username or email (Lam, 2027-01-02): usernames cannot
         contain "@" (registration rule), so an identifier with
         one is an email. The admin account is recognised by its
         stored email too; a learner profile by its hashed
         email_key. Same generic failure, same per-account
         lockout, whichever identifier was typed. */
      const email = identifier.includes("@")
        ? normalizeEmail(identifier)
        : "";
      let asAdmin = usernameKey === "admin";
      if (email && !asAdmin) {
        const existingAdmin = await loadAdminAccount(ctx);
        if (existingAdmin?.email) {
          const adminEmail = normalizeEmail(
            await decryptField(ctx, existingAdmin.email),
          );
          asAdmin = adminEmail !== "" && adminEmail === email;
        }
      }

      if (asAdmin) {
        const ownerHere = Boolean(ctx.viewer?.isOwner);
        // Preconfigured super-admin: always present (created on
        // first load / here), never dependent on who asks first.
        let admin = await ensureAdminAccount(ctx, true);
        if (!admin) {
          await verifyPassword(args.password, DUMMY_PASSWORD_HASH);
          await logAuthFailure("AUTH_INVALID_CREDENTIALS", "admin");
          throw generic;
        }
        const typedDefault =
          args.password.trim().toLowerCase() === "admin";
        // Static setup code: first configuration only (default
        // password still active). Recovery: generated/env one-time
        // code only.
        const codeKind = await checkAdminCode(
          ctx,
          args.setupCode,
          admin.isDefault === 1,
        );
        const codeOk = codeKind !== null;
        // Recovery: default password + one-time recovery code
        // resets a forgotten custom password back to the default
        // (forced change), even while locked out, and consumes
        // the code.
        if (admin.isDefault !== 1 && typedDefault && codeOk) {
          await consumeAdminCode(ctx, codeKind, args.setupCode);
          const now = new Date();
          await db
            .update(schema.adminAccount)
            .set({
              passwordHash: await hashPassword("admin"),
              isDefault: 1,
              failedAttempts: 0,
              lockedUntil: null,
              sessionTokenHash: "",
              sessionExpiresAt: null,
              updatedAt: now,
            })
            .where(eq(schema.adminAccount.id, 1));
          admin = (await loadAdminAccount(ctx)) ?? admin;
        }
        try {
          assertNotLocked(admin.lockedUntil);
        } catch (locked) {
          await logAuthFailure("AUTH_LOCKED", "admin");
          throw locked;
        }
        const passwordOk =
          admin.isDefault === 1 && typedDefault
            ? true
            : await verifyPassword(args.password, admin.passwordHash);
        if (!passwordOk) {
          await db
            .update(schema.adminAccount)
            .set({
              ...lockoutUpdate(admin.failedAttempts),
              updatedAt: new Date(),
            })
            .where(eq(schema.adminAccount.id, 1));
          await logAuthFailure("AUTH_INVALID_CREDENTIALS", "admin");
          throw generic;
        }
        if (admin.isDefault === 1 && !ownerHere && !codeOk) {
          // Correct default password but no setup code: does not
          // count toward the lockout (mobile keyboards, first visit).
          await logAuthFailure("AUTH_SETUP_CODE_REQUIRED", "admin");
          throw new Error("AUTH_SETUP_CODE_REQUIRED");
        }
        // A generated/env code used for the first sign-in is
        // consumed too (the static first-configuration code
        // simply stops working once the password is changed).
        if (admin.isDefault === 1)
          await consumeAdminCode(ctx, codeKind, args.setupCode);
        const token = await startSession(ctx, "admin");
        const fresh = (await loadAdminAccount(ctx)) ?? admin;
        return {
          token,
          user: await publicAdmin(ctx, fresh),
          // Panel opens only once the default password is changed.
          isAdmin: fresh.isDefault !== 1,
          mustChangePassword: fresh.isDefault === 1,
        };
      }

      const profile = await findProfileByIdentifier(ctx, identifier);
      if (!profile) {
        await verifyPassword(args.password, DUMMY_PASSWORD_HASH);
        await logAuthFailure("AUTH_INVALID_CREDENTIALS", "unknown");
        throw generic;
      }
      try {
        assertNotLocked(profile.lockedUntil);
      } catch (locked) {
        await logAuthFailure("AUTH_LOCKED", "learner");
        throw locked;
      }
      const passwordOk = await verifyPassword(
        args.password,
        profile.passwordHash,
      );
      if (!passwordOk) {
        await db
          .update(schema.profiles)
          .set({
            ...lockoutUpdate(profile.failedAttempts),
            updatedAt: new Date(),
          })
          .where(eq(schema.profiles.id, profile.id));
        await logAuthFailure("AUTH_INVALID_CREDENTIALS", "learner");
        throw generic;
      }
      const token = await startSession(ctx, "profile", profile.id);
      return {
        token,
        user: await publicProfile(ctx, profile),
        isAdmin: profile.isAdmin === 1 || profile.isSuperAdmin === 1,
        mustChangePassword: false,
      };
    },
  }),

  signOut: defineAction({
    description: "Ends the current account session (learner or admin).",
    request: z.object({ authToken: authTokenSchema }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const session = await resolveSession(ctx, args.authToken);
      if (session) {
        const db = ctx.db<typeof schema>();
        if (session.kind === "admin")
          await db
            .update(schema.adminAccount)
            .set({ sessionTokenHash: "", sessionExpiresAt: null })
            .where(eq(schema.adminAccount.id, 1));
        else
          await db
            .update(schema.profiles)
            .set({ sessionTokenHash: "", sessionExpiresAt: null })
            .where(eq(schema.profiles.id, session.profile.id));
      }
      return { ok: true };
    },
  }),

  updateProfileInfo: defineAction({
    description:
      "Updates the signed-in account's personal information (gender, date of birth, nationality, email, avatar; for the admin account, its email and avatar). Email stays unique across learner accounts.",
    request: z.object({
      authToken: authTokenSchema,
      gender: z.string().trim().max(40).default(""),
      birthDate: z
        .string()
        .trim()
        .regex(/^(\d{4}-\d{2}-\d{2})?$/)
        .default(""),
      nationality: z.string().trim().max(80).default(""),
      email: z.string().trim().max(200).default(""),
      avatar: z.number().int().min(-1).max(15).default(-1),
    }),
    response: z.object({ user: publicUserSchema }),
    async handler(ctx, args) {
      const session = await requireSession(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      const email = normalizeEmail(args.email);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        throw new Error("Enter a valid email address.");
      if (session.kind === "admin") {
        await db
          .update(schema.adminAccount)
          .set({
            email: await encryptField(ctx, email),
            updatedAt: new Date(),
          })
          .where(eq(schema.adminAccount.id, 1));
        await saveAdminAvatar(ctx, args.avatar);
        const fresh = await loadAdminAccount(ctx);
        if (!fresh) throw new Error("Admin account not found.");
        return { user: await publicAdmin(ctx, fresh) };
      }
      const profile = session.profile;
      if (!args.gender || !args.birthDate || !args.nationality || !email)
        throw new Error(
          "Gender, date of birth, nationality and email are all required.",
        );
      const emailKey = await sha256Hex(email);
      const [sameEmail] = await db
        .select({ id: schema.profiles.id })
        .from(schema.profiles)
        .where(eq(schema.profiles.emailKey, emailKey))
        .limit(1);
      if (sameEmail && sameEmail.id !== profile.id)
        throw new Error("Another account already uses this email address.");
      await db
        .update(schema.profiles)
        .set({
          gender: await encryptField(ctx, args.gender),
          birthDate: await encryptField(ctx, args.birthDate),
          nationality: await encryptField(ctx, args.nationality),
          email: await encryptField(ctx, email),
          emailKey,
          avatar: args.avatar,
          updatedAt: new Date(),
        })
        .where(eq(schema.profiles.id, profile.id));
      const [fresh] = await db
        .select()
        .from(schema.profiles)
        .where(eq(schema.profiles.id, profile.id))
        .limit(1);
      if (!fresh) throw new Error("Account not found.");
      return { user: await publicProfile(ctx, fresh) };
    },
  }),

  changePassword: defineAction({
    description:
      "Changes the signed-in learner account's password (current password required; the new one must be at least 8 characters with a letter and a digit).",
    request: z.object({
      authToken: authTokenSchema,
      currentPassword: z.string().min(1).max(200),
      newPassword: z.string().min(1).max(200),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const session = await requireSession(ctx, args.authToken);
      if (session.kind !== "profile")
        throw new Error("Use the admin password change for the admin account.");
      const profile = session.profile;
      if (!(await verifyPassword(args.currentPassword, profile.passwordHash)))
        throw new Error("AUTH_INVALID_CREDENTIALS");
      validateNewPassword(args.newPassword, profile.username, false);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.profiles)
        .set({
          passwordHash: await hashPassword(args.newPassword),
          failedAttempts: 0,
          lockedUntil: null,
          updatedAt: new Date(),
        })
        .where(eq(schema.profiles.id, profile.id));
      return { ok: true };
    },
  }),

  adminChangePassword: defineAction({
    description:
      "Changes the admin account password (current password required, at least 10 characters with a letter and a digit); clears the default-password flag so the admin interface opens.",
    request: z.object({
      authToken: authTokenSchema,
      currentPassword: z.string().min(1).max(200),
      newPassword: z.string().min(1).max(200),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const session = await requireSession(ctx, args.authToken);
      if (session.kind !== "admin")
        throw new Error("Sign in with the admin account first.");
      const admin = session.admin;
      const currentOk =
        admin.isDefault === 1 &&
        args.currentPassword.trim().toLowerCase() === "admin"
          ? true
          : await verifyPassword(args.currentPassword, admin.passwordHash);
      if (!currentOk) throw new Error("AUTH_INVALID_CREDENTIALS");
      validateNewPassword(args.newPassword, "admin", true);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.adminAccount)
        .set({
          passwordHash: await hashPassword(args.newPassword),
          isDefault: 0,
          failedAttempts: 0,
          lockedUntil: null,
          updatedAt: new Date(),
        })
        .where(eq(schema.adminAccount.id, 1));
      return { ok: true };
    },
  }),

  requestPasswordReset: defineAction({
    description:
      "Password-reset request for a learner account (no anti-bot check). When an email provider is configured (Admin → Users, e.g. Brevo with a verified sender domain), a one-time code is issued and emailed automatically the moment the learner asks — no manual admin action, and the code is never shown in Admin. The manual Admin → Users issuance is only the fallback when no provider is configured or the send fails; every automatic attempt is traced (email_status/email_error) for the admin. Anti-abuse throttles: no new automatic code within 10 minutes of a sent one, at most 5 automatic sends per account per 24 hours. Always answers the same way whether or not the account exists. For the admin account, only the verified Space owner gets the direct reset path.",
    request: z.object({
      // Username OR email address (case-insensitive).
      username: z.string().trim().min(1).max(200),
    }),
    response: z.object({
      ok: z.boolean(),
      ownerReset: z.boolean(),
      adminAccount: z.boolean(),
    }),
    async handler(ctx, args) {
      const identifier = args.username.trim();
      const usernameKey = usernameKeyOf(identifier);
      if (usernameKey === "admin")
        return {
          ok: true,
          ownerReset: Boolean(ctx.viewer?.isOwner),
          adminAccount: true,
        };
      const db = ctx.db<typeof schema>();
      const profile = await findProfileByIdentifier(ctx, identifier);
      if (profile) {
        const requests = await db
          .select()
          .from(schema.passwordResetRequests)
          .where(eq(schema.passwordResetRequests.profileId, profile.id))
          .orderBy(desc(schema.passwordResetRequests.requestedAt));
        const active = requests.find(
          (r) =>
            r.status === "pending" ||
            r.status === "issued" ||
            r.status === "emailed",
        );
        /* Automatic send, immediately on the learner's request
           (Lam, 2027-01-01: "toujours pas automatisé, nécessite
           encore action manuelle" — no manual step may remain
           when a provider is configured). Throttles count actual
           sends only: a code emailed in the last 10 minutes is
           not resent (it is still valid), at most 5 automatic
           sends per account per 24 hours. A dismissed request no
           longer blocks the automatic path. Every outcome is
           traced on the request row for Admin → Users; the manual
           issuance is the fallback only. */
        const settings = await loadEmailSettings(ctx);
        const now = Date.now();
        const sentLastDay = requests.filter(
          (r) =>
            r.emailStatus === "sent" &&
            r.emailSentAt &&
            now - r.emailSentAt.getTime() < 24 * 3600_000,
        );
        const recentlySent = sentLastDay.some(
          (r) => r.emailSentAt && now - r.emailSentAt.getTime() < 600_000,
        );
        const profileEmail = await decryptField(ctx, profile.email);
        let traceStatus = "";
        let traceError = "";
        if (!emailConfigured(settings)) {
          traceStatus = "not_configured";
          traceError = "not_configured";
        } else if (!profileEmail) {
          traceStatus = "no_email";
          traceError = "no_email";
        } else if (recentlySent) {
          traceStatus = "throttled";
          traceError = "code already emailed in the last 10 minutes";
        } else if (sentLastDay.length >= 5) {
          traceStatus = "throttled";
          traceError = "5 automatic codes already emailed in 24 hours";
        }
        if (!traceStatus) {
          const { code, requestId } = await issueResetCodeForProfile(
            ctx,
            profile,
            { status: "emailed", emailStatus: "sending" },
          );
          const mail = resetCodeEmail(profile.username, code);
          const result = await sendProviderEmail(ctx, {
            to: profileEmail,
            subject: mail.subject,
            text: mail.text,
          });
          if (result.sent) {
            await traceResetEmail(ctx, requestId, "sent", "");
          } else {
            /* Provider refused: cancel the unsent code, keep the
               same row pending for the manual fallback, with the
               refusal traced — never a fake "sent" state. */
            const db2 = ctx.db<typeof schema>();
            await db2
              .update(schema.passwordResetRequests)
              .set({
                status: "pending",
                codeHash: "",
                codeExpiresAt: null,
                issuedAt: null,
              })
              .where(eq(schema.passwordResetRequests.id, requestId));
            await traceResetEmail(ctx, requestId, "failed", result.error);
          }
        } else if (active && active.status !== "emailed") {
          /* Keep the existing pending/issued request, but refresh
             its trace so Admin sees why nothing was emailed. */
          await traceResetEmail(ctx, active.id, traceStatus, traceError);
        } else if (!active) {
          await db.insert(schema.passwordResetRequests).values({
            id: randomHex(16),
            profileId: profile.id,
            username: profile.username,
            status: "pending",
            requestedAt: new Date(),
            emailStatus: traceStatus,
            emailError: traceError,
          });
        }
        /* traceStatus with an active "emailed" request (throttled
           resend): the code already in the inbox stays the valid
           one; nothing new is created. */
      }
      return { ok: true, ownerReset: false, adminAccount: false };
    },
  }),

  resetPasswordWithCode: defineAction({
    description:
      "Sets a new learner password with the one-time code emailed automatically on request (or issued manually by the administrator as fallback; 48-hour expiry, 5 wrong attempts burn the code, single use; the account is signed out everywhere).",
    request: z.object({
      // Username OR email address (case-insensitive).
      username: z.string().trim().min(1).max(200),
      code: z.string().trim().min(4).max(40),
      newPassword: z.string().min(1).max(200),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const invalid = new Error(
        "This code is invalid or expired. Ask the administrator for a new one.",
      );
      const db = ctx.db<typeof schema>();
      const logResetFailure = () =>
        recordErrorLog(ctx, {
          source: "auth",
          level: "warn",
          message: "Password reset failed: invalid or expired one-time code",
          code: "AUTH_RESET_CODE_INVALID",
          action: "resetPasswordWithCode",
        });
      const profile = await findProfileByIdentifier(ctx, args.username);
      if (!profile) {
        await logResetFailure();
        throw invalid;
      }
      const requests = await db
        .select()
        .from(schema.passwordResetRequests)
        .where(eq(schema.passwordResetRequests.profileId, profile.id))
        .orderBy(desc(schema.passwordResetRequests.requestedAt));
      const issued = requests.find(
        (r) => r.status === "issued" || r.status === "emailed",
      );
      if (
        !issued ||
        !issued.codeExpiresAt ||
        issued.codeExpiresAt.getTime() < Date.now()
      ) {
        await logResetFailure();
        throw invalid;
      }
      const normalized = args.code
        .trim()
        .toUpperCase()
        .replace(/[\s-]/g, "");
      const codeOk = timingSafeEqual(
        await sha256Hex(normalized),
        issued.codeHash,
      );
      if (!codeOk) {
        const attempts = issued.codeAttempts + 1;
        await db
          .update(schema.passwordResetRequests)
          .set({
            codeAttempts: attempts,
            status: attempts >= 5 ? "burned" : issued.status,
            resolvedAt: attempts >= 5 ? new Date() : null,
          })
          .where(eq(schema.passwordResetRequests.id, issued.id));
        await logResetFailure();
        throw invalid;
      }
      validateNewPassword(args.newPassword, profile.username, false);
      const now = new Date();
      await db
        .update(schema.profiles)
        .set({
          passwordHash: await hashPassword(args.newPassword),
          sessionTokenHash: "",
          sessionExpiresAt: null,
          failedAttempts: 0,
          lockedUntil: null,
          updatedAt: now,
        })
        .where(eq(schema.profiles.id, profile.id));
      await db
        .update(schema.passwordResetRequests)
        .set({ status: "used", codeHash: "", resolvedAt: now })
        .where(eq(schema.passwordResetRequests.id, issued.id));
      return { ok: true };
    },
  }),

  resetAdminPasswordByOwner: defineAction({
    description:
      "Verified Space owner only: sets a new admin account password directly (never available from the shared link; the new password cannot be the default).",
    request: z.object({
      newPassword: z.string().min(1).max(200),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      if (!ctx.viewer?.isOwner)
        throw new Error(
          "Owner only.",
        );
      validateNewPassword(args.newPassword, "admin", true);
      const admin = await ensureAdminAccount(ctx, true);
      if (!admin) throw new Error("Admin account not found.");
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.adminAccount)
        .set({
          passwordHash: await hashPassword(args.newPassword),
          isDefault: 0,
          failedAttempts: 0,
          lockedUntil: null,
          sessionTokenHash: "",
          sessionExpiresAt: null,
          updatedAt: new Date(),
        })
        .where(eq(schema.adminAccount.id, 1));
      return { ok: true };
    },
  }),

  generateAdminRecoveryCode: defineAction({
    description:
      "Verified Space owner only, in her own Muse (never from the shared link or Cloudflare): generates a one-time super-admin recovery code, shown once, hash-only storage, 60-minute expiry; generating a new code invalidates the previous one. On Cloudflare the equivalent is the ADMIN_RECOVERY_CODE Worker secret.",
    request: z.object({}),
    response: z.object({
      code: z.string(),
      expiresAt: z.string(),
    }),
    async handler(ctx) {
      if (!ctx.viewer?.isOwner)
        throw new Error(
          "Owner only.",
        );
      const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
      const bytes = new Uint8Array(16);
      crypto.getRandomValues(bytes);
      const raw = [...bytes]
        .map((b) => alphabet[b % alphabet.length])
        .join("");
      const code = raw.replace(/(.{4})(?=.)/g, "$1-");
      const expiresAt = Date.now() + ADMIN_RECOVERY_TTL_MS;
      const values = {
        key: ADMIN_RECOVERY_KEY,
        value: JSON.stringify({
          hash: await sha256Hex(normalizeRecoveryCode(code)),
          expiresAt,
          createdAt: Date.now(),
        }),
        updatedAt: new Date(),
      };
      const db = ctx.db<typeof schema>();
      await db
        .insert(schema.appSettings)
        .values(values)
        .onConflictDoUpdate({ target: schema.appSettings.key, set: values });
      return { code, expiresAt: new Date(expiresAt).toISOString() };
    },
  }),

  adminListProfiles: defineAction({
    description:
      "Admin only: lists the preconfigured super-admin account first, then every registered learner account (username, avatar, personal information, admin/super-admin flags, creation and last sign-in, XP and lessons done), plus password-reset requests with their automatic-email trace (emailed automatically / pending manual fallback / failure reason), for Admin → Users. The one-time code itself is never returned.",
    request: z.object({ authToken: authTokenSchema }),
    response: z.object({
      users: z.array(
        publicUserSchema.extend({
          xp: z.number(),
          lessonsDone: z.number(),
        }),
      ),
      resetRequests: z.array(
        z.object({
          id: z.string(),
          profileId: z.string(),
          username: z.string(),
          status: z.string(),
          requestedAt: z.string(),
          issuedAt: z.string().nullable(),
          codeExpiresAt: z.string().nullable(),
          emailStatus: z.string(),
          emailError: z.string(),
          emailSentAt: z.string().nullable(),
        }),
      ),
      adminEmail: z.string(),
      emailConfig: emailStatusSchema,
    }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      const [profiles, states, requests, admin] = await Promise.all([
        db.select().from(schema.profiles),
        db.select().from(schema.learnerState),
        db
          .select()
          .from(schema.passwordResetRequests)
          .orderBy(desc(schema.passwordResetRequests.requestedAt)),
        ensureAdminAccount(ctx, true),
      ]);
      const stateByKey = new Map(states.map((s) => [s.viewerKey, s]));
      const users = await Promise.all(
        profiles
          .slice()
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
          .map(async (profile) => {
            const row = stateByKey.get(`profile:${profile.id}`);
            const progress = row
              ? parseJson<{ done?: Record<string, number> }>(
                  row.progressJson,
                  {},
                )
              : {};
            return {
              ...(await publicProfile(ctx, profile)),
              xp: row?.xp ?? 0,
              lessonsDone: Object.keys(progress.done ?? {}).length,
            };
          }),
      );
      // The preconfigured super-admin heads the list (id "admin",
      // isSuperAdmin: the client shows no role, reset-code or
      // delete controls for it — its rights are permanent.
      // Promoted super-admin profiles also carry isSuperAdmin,
      // but keep their controls for the acting super-admin).
      if (admin) {
        const row = stateByKey.get("profile:admin");
        const progress = row
          ? parseJson<{ done?: Record<string, number> }>(
              row.progressJson,
              {},
            )
          : {};
        users.unshift({
          ...(await publicAdmin(ctx, admin)),
          xp: row?.xp ?? 0,
          lessonsDone: Object.keys(progress.done ?? {}).length,
        });
      }
      return {
        users,
        resetRequests: requests
          .filter(
            (r) =>
              r.status === "pending" ||
              r.status === "issued" ||
              r.status === "emailed",
          )
          .map((r) => ({
            id: r.id,
            profileId: r.profileId,
            username: r.username,
            status: r.status,
            requestedAt: r.requestedAt.toISOString(),
            issuedAt: r.issuedAt ? r.issuedAt.toISOString() : null,
            codeExpiresAt: r.codeExpiresAt
              ? r.codeExpiresAt.toISOString()
              : null,
            emailStatus: r.emailStatus,
            emailError: r.emailError,
            emailSentAt: r.emailSentAt ? r.emailSentAt.toISOString() : null,
          })),
        adminEmail: admin ? await decryptField(ctx, admin.email) : "",
        emailConfig: emailStatus(await loadEmailSettings(ctx)),
      };
    },
  }),

  adminDeleteProfile: defineAction({
    description:
      "Super-admin only (a plain admin cannot delete accounts): deletes a learner account with its saved progress, password-reset requests, contact messages, duels and friendships. The preconfigured admin account and the acting super-admin's own account cannot be deleted.",
    request: z.object({
      authToken: authTokenSchema,
      profileId: z.string().min(1).max(100),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const actor = await requireSuperAdmin(ctx, args.authToken);
      if (args.profileId === "admin")
        throw new Error("The preconfigured admin account cannot be deleted.");
      if (actor.kind === "profile" && actor.profile.id === args.profileId)
        throw new Error("You cannot delete your own account.");
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.duels)
        .where(
          or(
            eq(schema.duels.challengerId, args.profileId),
            eq(schema.duels.opponentId, args.profileId),
          ),
        );
      await db
        .delete(schema.friendships)
        .where(
          or(
            eq(schema.friendships.requesterId, args.profileId),
            eq(schema.friendships.addresseeId, args.profileId),
          ),
        );
      await db
        .delete(schema.contactMessages)
        .where(eq(schema.contactMessages.profileId, args.profileId));
      await db
        .delete(schema.passwordResetRequests)
        .where(
          eq(schema.passwordResetRequests.profileId, args.profileId),
        );
      await db
        .delete(schema.learnerState)
        .where(
          eq(schema.learnerState.viewerKey, `profile:${args.profileId}`),
        );
      await db
        .delete(schema.profiles)
        .where(eq(schema.profiles.id, args.profileId));
      return { ok: true };
    },
  }),

  adminSetProfileAdmin: defineAction({
    description:
      "Super-admin only (a plain admin cannot promote anyone): grants plain administrator rights (isAdmin=true, super-admin flag cleared) or removes all admin rights (isAdmin=false) on a learner profile. Kept for compatibility; adminSetProfileRole is the full role control. A super-admin cannot demote themselves; the preconfigured 'admin' account always keeps its rights.",
    request: z.object({
      authToken: authTokenSchema,
      profileId: z.string().min(1).max(100),
      isAdmin: z.boolean(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const actor = await requireSuperAdmin(ctx, args.authToken);
      if (args.profileId === "admin")
        throw new Error("The preconfigured admin account keeps its rights.");
      if (
        actor.kind === "profile" &&
        actor.profile.id === args.profileId &&
        !args.isAdmin
      )
        throw new Error("You cannot remove your own admin rights.");
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.profiles)
        .set({
          isAdmin: args.isAdmin ? 1 : 0,
          isSuperAdmin: 0,
          updatedAt: new Date(),
        })
        .where(eq(schema.profiles.id, args.profileId));
      return { ok: true };
    },
  }),

  adminSetProfileRole: defineAction({
    description:
      "Super-admin only: designates a user as super-admin, admin or learner (Lam, 2027-01-01). A plain admin cannot promote or demote anyone. The preconfigured 'admin' account keeps permanent super-admin rights and cannot be changed; a promoted super-admin cannot demote themselves (the preconfigured admin can change anyone else). Super-admin implies admin rights.",
    request: z.object({
      authToken: authTokenSchema,
      profileId: z.string().min(1).max(100),
      role: z.enum(["learner", "admin", "superadmin"]),
    }),
    response: z.object({ ok: z.boolean(), role: z.string() }),
    async handler(ctx, args) {
      const actor = await requireSuperAdmin(ctx, args.authToken);
      if (args.profileId === "admin")
        throw new Error("The preconfigured admin account keeps its rights.");
      if (
        actor.kind === "profile" &&
        actor.profile.id === args.profileId &&
        args.role !== "superadmin"
      )
        throw new Error(
          "You cannot demote yourself: ask the preconfigured admin account.",
        );
      const db = ctx.db<typeof schema>();
      const [target] = await db
        .select({ id: schema.profiles.id })
        .from(schema.profiles)
        .where(eq(schema.profiles.id, args.profileId))
        .limit(1);
      if (!target) throw new Error("Account not found.");
      await db
        .update(schema.profiles)
        .set({
          isAdmin: args.role === "learner" ? 0 : 1,
          isSuperAdmin: args.role === "superadmin" ? 1 : 0,
          updatedAt: new Date(),
        })
        .where(eq(schema.profiles.id, args.profileId));
      return { ok: true, role: args.role };
    },
  }),

  adminIssueResetCode: defineAction({
    description:
      "Admin or super-admin only, explicit manual fallback (Lam, 2027-01-01): issues a one-time password-reset code by hand ONLY when the learner's automatic email failed or no provider is configured (the failed request in Admin → Users carries the button). When the automatic send succeeded, manual issuance is refused and the code is never shown. The manual code (48-hour expiry, shown once) is returned with the learner's email for the ready-to-copy message; no automatic email is attempted here — sending it is the administrator's explicit act. The original failure trace is kept on the request row.",
    request: z.object({
      authToken: authTokenSchema,
      profileId: z.string().min(1).max(100),
    }),
    response: z.object({
      code: z.string(),
      username: z.string(),
      profileEmail: z.string(),
      fromEmail: z.string(),
      emailSent: z.boolean(),
      emailError: z.string(),
    }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      const [profile] = await db
        .select()
        .from(schema.profiles)
        .where(eq(schema.profiles.id, args.profileId))
        .limit(1);
      if (!profile) throw new Error("Account not found.");
      /* Manual fallback gate: the learner's latest active reset
         request must show a failed / unconfigured automatic send.
         No request, an automatically emailed code, or a throttled
         resend all refuse here — the button is hidden in those
         cases too, but the server is the authority. */
      const requests = await db
        .select()
        .from(schema.passwordResetRequests)
        .where(eq(schema.passwordResetRequests.profileId, profile.id))
        .orderBy(desc(schema.passwordResetRequests.requestedAt));
      const active = requests.find(
        (r) =>
          r.status === "pending" ||
          r.status === "issued" ||
          r.status === "emailed",
      );
      if (!active)
        throw new Error(
          "No password-reset request for this account: the learner must ask first (Profile → Forgot your password?). Manual issuance only follows a failed automatic send.",
        );
      if (!manualResetCodeAvailable(active))
        throw new Error(
          active.status === "emailed" || active.emailStatus === "sent"
            ? "The one-time code was already emailed automatically to the learner: manual issuance is only available when automatic sending fails."
            : "Manual issuance is only available when automatic sending fails (or no email provider is configured).",
        );
      const failureStatus = active.emailStatus || "not_configured";
      const failureError = active.emailError || failureStatus;
      const { code } = await issueResetCodeForProfile(ctx, profile, {
        status: "issued",
        emailStatus: failureStatus,
        emailError: failureError,
      });
      const profileEmail = await decryptField(ctx, profile.email);
      const admin = await loadAdminAccount(ctx);
      const settings = await loadEmailSettings(ctx);
      return {
        code,
        username: profile.username,
        profileEmail,
        fromEmail: emailConfigured(settings)
          ? settings.fromEmail
          : admin
            ? await decryptField(ctx, admin.email)
            : "",
        emailSent: false,
        emailError: failureError,
      };
    },
  }),

  adminSaveEmailConfig: defineAction({
    description:
      "Admin only: configures the automatic one-time-code email provider (Brevo or Resend free tier, or none for the manual admin-issued code). The sender address must be verified with the provider — a do-not-reply@ address only works on a domain verified there (SPF/DKIM); an invented sender is rejected. The API key is stored encrypted, is write-only (empty keeps the saved key), and is never returned, exported or put in code.",
    request: z.object({
      authToken: authTokenSchema,
      provider: z.enum(["none", "brevo", "resend"]),
      fromEmail: z.string().trim().max(200).default(""),
      fromName: z.string().trim().max(80).default(""),
      apiKey: z.string().trim().max(300).default(""),
      clearApiKey: z.boolean().default(false),
    }),
    response: z.object({ emailConfig: emailStatusSchema }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      if (emailEnvOverride())
        throw new Error(
          "Email is configured by Worker secrets on this deployment (EMAIL_PROVIDER / BREVO_API_KEY / RESEND_API_KEY / EMAIL_FROM): change it there, not here.",
        );
      const fromEmail = normalizeEmail(args.fromEmail);
      if (args.provider !== "none") {
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(fromEmail))
          throw new Error(
            "Enter the verified sender address (the one verified with Brevo, or on your verified Resend domain). An invented address cannot send.",
          );
      }
      const current = await loadEmailSettings(ctx);
      const apiKey = args.clearApiKey
        ? ""
        : args.apiKey.trim() || current.apiKey;
      if (args.provider !== "none" && !apiKey)
        throw new Error(
          "Paste the provider API key (Brevo: SMTP & API → API keys; Resend: API Keys). It is stored encrypted and never shown again.",
        );
      await saveEmailSettings(ctx, {
        provider: args.provider,
        fromEmail,
        fromName: args.fromName.trim() || "My Cantonese Materials",
        apiKeyEnc: apiKey ? await encryptField(ctx, apiKey) : "",
      });
      return { emailConfig: emailStatus(await loadEmailSettings(ctx)) };
    },
  }),

  adminTestEmail: defineAction({
    description:
      "Admin only: sends a test email through the configured provider to the administrator email address (or the address given), so the sender verification and API key can be checked before a learner needs a code. Reports the provider's refusal verbatim when it fails.",
    request: z.object({
      authToken: authTokenSchema,
      to: z.string().trim().max(200).default(""),
    }),
    response: z.object({
      sent: z.boolean(),
      to: z.string(),
      error: z.string(),
    }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const admin = await loadAdminAccount(ctx);
      const to =
        normalizeEmail(args.to) ||
        (admin ? await decryptField(ctx, admin.email) : "");
      if (!to)
        throw new Error(
          "Save the administrator email first (or type a test recipient): the test is sent there.",
        );
      const result = await sendProviderEmail(ctx, {
        to,
        subject: "Test — My Cantonese Materials automatic email",
        text: "This is a test from My Cantonese Materials. If you received it, the automatic one-time-code email is configured: password-reset codes will be emailed to learners automatically. / Ceci est un test : si tu le reçois, l'envoi automatique des codes à usage unique fonctionne.",
      });
      return { sent: result.sent, to, error: result.error };
    },
  }),

  adminSaveEmail: defineAction({
    description:
      "Admin only: saves the administrator email address (encrypted at rest), shown as the sender in ready-to-copy password-reset emails.",
    request: z.object({
      authToken: authTokenSchema,
      email: z.string().trim().max(200),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const email = normalizeEmail(args.email);
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        throw new Error("Enter a valid email address.");
      await ensureAdminAccount(ctx, true);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.adminAccount)
        .set({
          email: await encryptField(ctx, email),
          updatedAt: new Date(),
        })
        .where(eq(schema.adminAccount.id, 1));
      return { ok: true };
    },
  }),

  adminDismissResetRequest: defineAction({
    description:
      "Admin only: dismisses a pending password-reset request (the learner can ask again after one hour).",
    request: z.object({
      authToken: authTokenSchema,
      requestId: z.string().min(1).max(100),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.passwordResetRequests)
        .set({ status: "dismissed", codeHash: "", resolvedAt: new Date() })
        .where(eq(schema.passwordResetRequests.id, args.requestId));
      return { ok: true };
    },
  }),

  /* ================= Contact messages (restored) =================
     A signed-in learner writes to the administrator from the
     footer "Contact" form; the administrator reads the messages
     in Admin → Messages. Nobody else can read them. */

  sendContactMessage: defineAction({
    description:
      "Signed-in learner only: sends a contact message (subject + message) to the administrator, with the anti-bot arithmetic check. Limits: 5 messages per day per account, the same message cannot be resent within an hour, at most 3 links. The message appears in Admin → Messages; no email is sent.",
    request: z.object({
      authToken: authTokenSchema,
      subject: z.string().trim().min(1).max(160),
      message: z.string().trim().min(1).max(4000),
      challengeId: z.string().min(1).max(100),
      challengeAnswer: z.string().trim().min(1).max(20),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const session = await requireSession(ctx, args.authToken);
      if (session.kind !== "profile")
        throw new Error(
          "The admin account receives the messages: sign in with a learner account to write one.",
        );
      await verifyAuthChallenge(
        ctx,
        args.challengeId,
        args.challengeAnswer,
      );
      const subject = args.subject.trim();
      const body = args.message.trim();
      const links = body.match(/https?:\/\/|www\./gi) ?? [];
      if (links.length > 3)
        throw new Error(
          "Too many links in the message (3 maximum). Remove some and try again.",
        );
      const db = ctx.db<typeof schema>();
      const now = Date.now();
      const recent = await db
        .select()
        .from(schema.contactMessages)
        .where(
          eq(schema.contactMessages.profileId, session.profile.id),
        )
        .orderBy(desc(schema.contactMessages.createdAt))
        .limit(20);
      const lastDay = recent.filter(
        (m) => m.createdAt.getTime() > now - 24 * 3600_000,
      );
      if (lastDay.length >= 5)
        throw new Error(
          "Message limit reached: 5 messages per day per account. Try again tomorrow.",
        );
      const contentHash = await sha256Hex(`${subject}\n${body}`);
      const duplicate = recent.some(
        (m) =>
          m.contentHash === contentHash &&
          m.createdAt.getTime() > now - 3600_000,
      );
      if (duplicate)
        throw new Error(
          "This exact message was already sent less than an hour ago.",
        );
      await db.insert(schema.contactMessages).values({
        id: randomHex(16),
        profileId: session.profile.id,
        username: session.profile.username,
        email: session.profile.email,
        subject: await encryptField(ctx, subject),
        body: await encryptField(ctx, body),
        contentHash,
        isRead: 0,
        createdAt: new Date(now),
        readAt: null,
      });
      return { ok: true };
    },
  }),

  adminListContactMessages: defineAction({
    description:
      "Admin only: lists the contact messages sent by learners (newest first: sender username, avatar and email, subject, message, date, read or unread) plus the unread count, for Admin → Messages.",
    request: z.object({ authToken: authTokenSchema }),
    response: z.object({
      messages: z.array(
        z.object({
          id: z.string(),
          profileId: z.string(),
          username: z.string(),
          avatar: z.number(),
          email: z.string(),
          subject: z.string(),
          body: z.string(),
          isRead: z.boolean(),
          createdAt: z.string(),
          readAt: z.string().nullable(),
        }),
      ),
      unreadCount: z.number(),
    }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.contactMessages)
        .orderBy(desc(schema.contactMessages.createdAt))
        .limit(500);
      const senderProfiles = await db
        .select({ id: schema.profiles.id, avatar: schema.profiles.avatar })
        .from(schema.profiles);
      const avatarById = new Map(
        senderProfiles.map((p) => [p.id, p.avatar]),
      );
      const messages = await Promise.all(
        rows.map(async (row) => ({
          id: row.id,
          profileId: row.profileId,
          username: row.username,
          avatar: avatarById.get(row.profileId) ?? -1,
          email: await decryptField(ctx, row.email),
          subject: await decryptField(ctx, row.subject),
          body: await decryptField(ctx, row.body),
          isRead: row.isRead === 1,
          createdAt: row.createdAt.toISOString(),
          readAt: row.readAt ? row.readAt.toISOString() : null,
        })),
      );
      return {
        messages,
        unreadCount: messages.filter((m) => !m.isRead).length,
      };
    },
  }),

  adminUpdateContactMessage: defineAction({
    description:
      "Admin only: marks one contact message as read or unread, or deletes it, from Admin → Messages.",
    request: z.object({
      authToken: authTokenSchema,
      messageId: z.string().min(1).max(100),
      action: z.enum(["read", "unread", "delete"]),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      if (args.action === "delete") {
        await db
          .delete(schema.contactMessages)
          .where(eq(schema.contactMessages.id, args.messageId));
      } else {
        await db
          .update(schema.contactMessages)
          .set({
            isRead: args.action === "read" ? 1 : 0,
            readAt: args.action === "read" ? new Date() : null,
          })
          .where(eq(schema.contactMessages.id, args.messageId));
      }
      return { ok: true };
    },
  }),

  /* ================= Asynchronous duels (restored) ================= */

  listDuels: defineAction({
    description:
      "Signed-in account only: returns the signed-in player, a random default opponent drawn server-side among learner accounts without admin rights (admin accounts are hidden from opponents; avatar, username, gender and nationality badges), the friend lists (accepted friends, incoming and outgoing requests), every duel the account takes part in (newest first), and its duel statistics. Duels are asynchronous: both players answer the same 10 questions from the shared seed whenever they like.",
    request: z.object({ authToken: authTokenSchema }),
    response: z.object({
      me: duelPlayerSchema,
      randomOpponent: duelPlayerSchema.nullable(),
      friends: z.array(friendSchema),
      incomingRequests: z.array(friendSchema),
      outgoingRequests: z.array(friendSchema),
      duels: z.array(duelSchema),
      stats: duelStatsSchema,
    }),
    async handler(ctx, args) {
      const session = await requireDuelSession(ctx, args.authToken);
      const me = duelParticipantId(session);
      const isAdminAccount = sessionIsAdminAccount(session);
      const [players, loaded, opponent, lists] = await Promise.all([
        duelPlayers(ctx),
        loadDuelsFor(ctx, me),
        isAdminAccount
          ? Promise.resolve(null)
          : randomOpponentFor(ctx, me),
        isAdminAccount
          ? Promise.resolve({ friends: [], incoming: [], outgoing: [] })
          : friendListsFor(ctx, me),
      ]);
      const byId = new Map(players.map((p) => [p.id, p]));
      return {
        me: duelPlayerOrFallback(byId, me),
        randomOpponent: opponent,
        friends: lists.friends,
        incomingRequests: lists.incoming,
        outgoingRequests: lists.outgoing,
        duels: loaded.duels,
        stats: loaded.stats,
      };
    },
  }),

  randomDuelOpponent: defineAction({
    description:
      "Signed-in learner only: draws another random duel opponent server-side among learner accounts without admin rights (admin accounts are never proposed), avoiding the excluded account when someone else is available. Returns null when no eligible learner exists yet.",
    request: z.object({
      authToken: authTokenSchema,
      excludeId: z.string().max(100).default(""),
    }),
    response: z.object({ randomOpponent: duelPlayerSchema.nullable() }),
    async handler(ctx, args) {
      const session = await requireDuelSession(ctx, args.authToken);
      if (sessionIsAdminAccount(session))
        return { randomOpponent: null };
      return {
        randomOpponent: await randomOpponentFor(
          ctx,
          duelParticipantId(session),
          args.excludeId || undefined,
        ),
      };
    },
  }),

  sendFriendRequest: defineAction({
    description:
      "Signed-in learner only: sends a friend request to the account matching the given username or email address. Always answers the same neutral way whether or not the account exists, is an admin account (hidden), is oneself, or already has a pending/accepted/declined relation — no account enumeration, and email addresses are never exposed. A mutual pending request is accepted.",
    request: z.object({
      authToken: authTokenSchema,
      identifier: z.string().trim().min(1).max(200),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const session = await requireDuelSession(ctx, args.authToken);
      // Neutral answer in every case below.
      if (session.kind !== "profile" || session.profile.isAdmin === 1)
        return { ok: true };
      const me = session.profile;
      const identifier = args.identifier.trim();
      const db = ctx.db<typeof schema>();
      let target: ProfileRow | undefined;
      if (identifier.includes("@")) {
        const emailKey = await sha256Hex(normalizeEmail(identifier));
        [target] = await db
          .select()
          .from(schema.profiles)
          .where(eq(schema.profiles.emailKey, emailKey))
          .limit(1);
      } else {
        [target] = await db
          .select()
          .from(schema.profiles)
          .where(
            eq(schema.profiles.usernameKey, usernameKeyOf(identifier)),
          )
          .limit(1);
      }
      if (!target || target.id === me.id || target.isAdmin === 1)
        return { ok: true };
      const rows = await db
        .select()
        .from(schema.friendships)
        .where(
          or(
            and(
              eq(schema.friendships.requesterId, me.id),
              eq(schema.friendships.addresseeId, target.id),
            ),
            and(
              eq(schema.friendships.requesterId, target.id),
              eq(schema.friendships.addresseeId, me.id),
            ),
          ),
        )
        .orderBy(desc(schema.friendships.createdAt));
      const existing = rows[0];
      const now = new Date();
      if (existing) {
        if (existing.status === "accepted") return { ok: true };
        if (existing.status === "pending") {
          // Mutual request: accept it.
          if (existing.addresseeId === me.id)
            await db
              .update(schema.friendships)
              .set({ status: "accepted", respondedAt: now, updatedAt: now })
              .where(eq(schema.friendships.id, existing.id));
          return { ok: true };
        }
        // Declined: only ask again after 7 days, same row reused.
        if (
          existing.respondedAt &&
          now.getTime() - existing.respondedAt.getTime() < 7 * 86400_000
        )
          return { ok: true };
        await db
          .update(schema.friendships)
          .set({
            requesterId: me.id,
            addresseeId: target.id,
            status: "pending",
            createdAt: now,
            updatedAt: now,
            respondedAt: null,
          })
          .where(eq(schema.friendships.id, existing.id));
        return { ok: true };
      }
      const outgoing = await db
        .select()
        .from(schema.friendships)
        .where(
          and(
            eq(schema.friendships.requesterId, me.id),
            eq(schema.friendships.status, "pending"),
          ),
        );
      if (outgoing.length >= 20) return { ok: true };
      await db.insert(schema.friendships).values({
        id: randomHex(16),
        requesterId: me.id,
        addresseeId: target.id,
        status: "pending",
        createdAt: now,
        updatedAt: now,
        respondedAt: null,
      });
      return { ok: true };
    },
  }),

  respondFriendRequest: defineAction({
    description:
      "Signed-in learner only: accepts or declines a pending friend request addressed to them.",
    request: z.object({
      authToken: authTokenSchema,
      friendshipId: z.string().min(1).max(100),
      accept: z.boolean(),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const session = await requireDuelSession(ctx, args.authToken);
      if (session.kind !== "profile")
        throw new Error("Sign in with a learner account first.");
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(schema.friendships)
        .where(eq(schema.friendships.id, args.friendshipId))
        .limit(1);
      if (
        !row ||
        row.addresseeId !== session.profile.id ||
        row.status !== "pending"
      )
        throw new Error("This friend request no longer exists.");
      const now = new Date();
      await db
        .update(schema.friendships)
        .set({
          status: args.accept ? "accepted" : "declined",
          respondedAt: now,
          updatedAt: now,
        })
        .where(eq(schema.friendships.id, row.id));
      return { ok: true };
    },
  }),

  removeFriend: defineAction({
    description:
      "Signed-in learner only: removes an accepted friend or cancels an outgoing pending friend request.",
    request: z.object({
      authToken: authTokenSchema,
      friendshipId: z.string().min(1).max(100),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const session = await requireDuelSession(ctx, args.authToken);
      if (session.kind !== "profile")
        throw new Error("Sign in with a learner account first.");
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(schema.friendships)
        .where(eq(schema.friendships.id, args.friendshipId))
        .limit(1);
      if (
        !row ||
        (row.requesterId !== session.profile.id &&
          row.addresseeId !== session.profile.id)
      )
        throw new Error("This friendship no longer exists.");
      await db
        .delete(schema.friendships)
        .where(eq(schema.friendships.id, row.id));
      return { ok: true };
    },
  }),

  createDuel: defineAction({
    description:
      "Signed-in learner only: challenges a learner account without admin rights (the random opponent or a chosen friend; admin accounts are hidden from opponents and cannot be challenged) to an asynchronous duel — the same 10 vocabulary questions for both players, generated from a shared random seed. If an unfinished duel between the two accounts already exists it is returned instead of creating a duplicate.",
    request: z.object({
      authToken: authTokenSchema,
      opponentId: z.string().min(1).max(100),
    }),
    response: z.object({ duel: duelSchema, created: z.boolean() }),
    async handler(ctx, args) {
      const session = await requireDuelSession(ctx, args.authToken);
      const me = duelParticipantId(session);
      if (sessionIsAdminAccount(session))
        throw new Error(
          "Admin accounts are hidden from duel opponents: sign in with a learner account to duel.",
        );
      if (args.opponentId === me)
        throw new Error("You cannot challenge yourself.");
      const players = await duelPlayers(ctx);
      const byId = new Map(players.map((p) => [p.id, p]));
      const opponent = byId.get(args.opponentId);
      if (!opponent || opponent.isAdmin || opponent.id === "admin")
        throw new Error("That opponent is not available.");
      const db = ctx.db<typeof schema>();
      const mine = await db
        .select()
        .from(schema.duels)
        .where(
          or(
            eq(schema.duels.challengerId, me),
            eq(schema.duels.opponentId, me),
          ),
        )
        .orderBy(desc(schema.duels.createdAt))
        .limit(500);
      const existing = mine.find(
        (row) =>
          row.status === "open" &&
          (row.challengerScore === null || row.opponentScore === null) &&
          ((row.challengerId === me && row.opponentId === args.opponentId) ||
            (row.challengerId === args.opponentId &&
              row.opponentId === me)),
      );
      if (existing) return { duel: duelView(existing, byId), created: false };
      const pendingMine = mine.filter(
        (row) =>
          row.status === "open" &&
          (row.challengerScore === null || row.opponentScore === null),
      ).length;
      if (pendingMine >= 20)
        throw new Error(
          "You already have 20 duels in progress. Finish or cancel one first.",
        );
      const seedBytes = new Uint32Array(1);
      globalThis.crypto.getRandomValues(seedBytes);
      const now = new Date();
      const row: DuelRow = {
        id: randomHex(16),
        challengerId: me,
        opponentId: args.opponentId,
        seed: seedBytes[0] ?? 1,
        status: "open",
        challengerScore: null,
        challengerTimeMs: null,
        opponentScore: null,
        opponentTimeMs: null,
        createdAt: now,
        updatedAt: now,
      };
      await db.insert(schema.duels).values(row);
      return { duel: duelView(row, byId), created: true };
    },
  }),

  submitDuelScore: defineAction({
    description:
      "Signed-in account only: submits the signed-in player's result for one of their duels (score out of 10 and total time in milliseconds). Each player submits once; the higher score wins and the faster time breaks a tie.",
    request: z.object({
      authToken: authTokenSchema,
      duelId: z.string().min(1).max(100),
      score: z.number().int().min(0).max(10),
      timeMs: z.number().int().min(0).max(3_600_000),
    }),
    response: z.object({ duel: duelSchema }),
    async handler(ctx, args) {
      const session = await requireDuelSession(ctx, args.authToken);
      const me = duelParticipantId(session);
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(schema.duels)
        .where(eq(schema.duels.id, args.duelId))
        .limit(1);
      if (!row || (row.challengerId !== me && row.opponentId !== me))
        throw new Error("Duel not found.");
      if (row.status !== "open")
        throw new Error("This duel was declined or cancelled.");
      const isChallenger = row.challengerId === me;
      const already = isChallenger
        ? row.challengerScore
        : row.opponentScore;
      if (already !== null)
        throw new Error("You have already played this duel.");
      const now = new Date();
      if (isChallenger) {
        await db
          .update(schema.duels)
          .set({
            challengerScore: args.score,
            challengerTimeMs: args.timeMs,
            updatedAt: now,
          })
          .where(
            and(
              eq(schema.duels.id, row.id),
              isNull(schema.duels.challengerScore),
            ),
          );
      } else {
        await db
          .update(schema.duels)
          .set({
            opponentScore: args.score,
            opponentTimeMs: args.timeMs,
            updatedAt: now,
          })
          .where(
            and(
              eq(schema.duels.id, row.id),
              isNull(schema.duels.opponentScore),
            ),
          );
      }
      const [updated] = await db
        .select()
        .from(schema.duels)
        .where(eq(schema.duels.id, row.id))
        .limit(1);
      const players = await duelPlayers(ctx);
      return {
        duel: duelView(
          updated ?? row,
          new Map(players.map((p) => [p.id, p])),
        ),
      };
    },
  }),

  cancelDuel: defineAction({
    description:
      "Signed-in account only: declines a duel you were challenged to (before you have played it) or cancels a duel you created before your opponent has played it. A completed duel cannot be cancelled.",
    request: z.object({
      authToken: authTokenSchema,
      duelId: z.string().min(1).max(100),
    }),
    response: z.object({ duel: duelSchema }),
    async handler(ctx, args) {
      const session = await requireDuelSession(ctx, args.authToken);
      const me = duelParticipantId(session);
      const db = ctx.db<typeof schema>();
      const [row] = await db
        .select()
        .from(schema.duels)
        .where(eq(schema.duels.id, args.duelId))
        .limit(1);
      if (!row || (row.challengerId !== me && row.opponentId !== me))
        throw new Error("Duel not found.");
      if (row.status !== "open")
        throw new Error("This duel is already closed.");
      if (row.challengerScore !== null && row.opponentScore !== null)
        throw new Error("This duel is already finished.");
      let status: string;
      if (row.opponentId === me) {
        if (row.opponentScore !== null)
          throw new Error("You have already played this duel.");
        status = "declined";
      } else {
        if (row.opponentScore !== null)
          throw new Error(
            "Your opponent has already played: play your turn to finish the duel.",
          );
        status = "cancelled";
      }
      const now = new Date();
      await db
        .update(schema.duels)
        .set({ status, updatedAt: now })
        .where(
          and(eq(schema.duels.id, row.id), eq(schema.duels.status, "open")),
        );
      const [updated] = await db
        .select()
        .from(schema.duels)
        .where(eq(schema.duels.id, row.id))
        .limit(1);
      const players = await duelPlayers(ctx);
      return {
        duel: duelView(
          updated ?? { ...row, status, updatedAt: now },
          new Map(players.map((p) => [p.id, p])),
        ),
      };
    },
  }),

  /* ================= Error log (Admin → Error logs) ================= */

  reportClientError: defineAction({
    description:
      "Records a client-side failure reported by the app itself (uncaught error, unhandled rejection, playlist player failure, NMT model download failure) in the admin error log. Bounded and anti-spam: short fields only, client/playlist/nmt/lyrics sources only, identical reports de-duplicated, a global per-minute cap, and every field masked server-side (never a password, code, key, token or full email). Always answers ok so error reporting can never break the app.",
    request: z.object({
      source: z.enum(["client", "playlist", "nmt", "lyrics"]).default("client"),
      /* "info" carries crash breadcrumbs (NMT diagnostic /
         download started, line N in progress, finished): written
         BEFORE the heavy work and awaited, so a tab that dies
         mid-run still leaves a started-without-finished trace. */
      level: z.enum(["info", "warn", "error"]).default("error"),
      message: z.string().trim().min(1).max(500),
      code: z.string().trim().max(80).default(""),
      page: z.string().trim().max(120).default(""),
      detail: z.string().trim().max(1500).default(""),
    }),
    response: z.object({ ok: z.boolean(), accepted: z.boolean() }),
    async handler(ctx, args) {
      try {
        const db = ctx.db<typeof schema>();
        const since = Date.now() - 60_000;
        const recent = await db
          .select({
            source: schema.errorLogs.source,
            updatedAt: schema.errorLogs.updatedAt,
            occurrences: schema.errorLogs.occurrences,
          })
          .from(schema.errorLogs)
          .orderBy(desc(schema.errorLogs.updatedAt))
          .limit(200);
        const clientLastMinute = recent
          .filter(
            (r) =>
              (r.source === "client" ||
                r.source === "playlist" ||
                r.source === "lyrics" ||
                r.source === "nmt") &&
              r.updatedAt.getTime() >= since,
          )
          .reduce((sum, r) => sum + Math.min(r.occurrences, 10), 0);
        if (clientLastMinute >= ERROR_LOG_CLIENT_MAX_PER_MINUTE)
          return { ok: true, accepted: false };
        const accepted = await recordErrorLog(ctx, {
          source: args.source,
          level: args.level,
          message: args.message,
          code: args.code,
          page: args.page,
          context: args.detail ? { detail: args.detail } : undefined,
        });
        return { ok: true, accepted };
      } catch {
        return { ok: true, accepted: false };
      }
    },
  }),

  adminListErrorLogs: defineAction({
    description:
      "Admin only (admin or super-admin session): lists recent error-log events (server, client, auth, email, NMT, playlist, lyrics) newest first, with search and source/level/period filters and pagination. Events are masked at write time; retention is the 500 most recent / 30 days.",
    request: z.object({
      authToken: authTokenSchema,
      source: z
        .enum(["all", "server", "client", "auth", "email", "nmt", "playlist", "lyrics"])
        .default("all"),
      level: z.enum(["all", "info", "warn", "error"]).default("all"),
      query: z.string().trim().max(200).default(""),
      period: z.enum(["all", "24h", "7d", "30d"]).default("all"),
      offset: z.number().int().min(0).max(500).default(0),
      limit: z.number().int().min(1).max(100).default(25),
    }),
    response: z.object({
      entries: z.array(
        z.object({
          id: z.string(),
          source: z.string(),
          level: z.string(),
          message: z.string(),
          code: z.string(),
          action: z.string(),
          page: z.string(),
          context: z.string(),
          occurrences: z.number(),
          createdAt: z.string(),
          updatedAt: z.string(),
        }),
      ),
      total: z.number(),
      stored: z.number(),
      counts: z.record(z.string(), z.number()),
    }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      await purgeErrorLogs(ctx).catch(() => {});
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.errorLogs)
        .orderBy(desc(schema.errorLogs.updatedAt))
        .limit(500);
      const sinceMs =
        args.period === "24h"
          ? Date.now() - 24 * 3600_000
          : args.period === "7d"
            ? Date.now() - 7 * 24 * 3600_000
            : args.period === "30d"
              ? Date.now() - 30 * 24 * 3600_000
              : 0;
      const filtered = rows.filter((r) =>
        matchesErrorLogFilter(
          {
            source: r.source,
            level: r.level,
            message: r.message,
            code: r.code,
            action: r.action,
            page: r.page,
            context: r.context,
            updatedAtMs: r.updatedAt.getTime(),
          },
          {
            source: args.source,
            level: args.level,
            query: args.query,
            sinceMs,
          },
        ),
      );
      const counts: Record<string, number> = {};
      for (const r of rows) counts[r.source] = (counts[r.source] ?? 0) + 1;
      return {
        entries: filtered
          .slice(args.offset, args.offset + args.limit)
          .map((r) => ({
            id: r.id,
            source: r.source,
            level: r.level,
            message: r.message,
            code: r.code,
            action: r.action,
            page: r.page,
            context: r.context,
            occurrences: r.occurrences,
            createdAt: r.createdAt.toISOString(),
            updatedAt: r.updatedAt.toISOString(),
          })),
        total: filtered.length,
        stored: rows.length,
        counts,
      };
    },
  }),

  adminClearErrorLogs: defineAction({
    description:
      "Admin only (admin or super-admin session): permanently clears every stored error-log event. The panel asks for confirmation first.",
    request: z.object({ authToken: authTokenSchema }),
    response: z.object({ ok: z.boolean(), cleared: z.number() }),
    async handler(ctx, args) {
      await requireAdmin(ctx, args.authToken);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select({ id: schema.errorLogs.id })
        .from(schema.errorLogs);
      if (rows.length) await db.delete(schema.errorLogs);
      return { ok: true, cleared: rows.length };
    },
  }),
};

/* Server-error capture for every action (Admin → Error logs):
   any handler failure is recorded (masked, de-duplicated, bounded
   retention) before the original error is rethrown unchanged, so
   client behaviour and generic auth messages are untouched.
   Authentication failures already recorded at their source in
   signIn / resetPasswordWithCode are not double-logged; admin
   access denials and expired sessions are classified as auth.
   The error-log actions themselves are excluded (a failing log
   read must not write, and clearing must stay cleared). */
function withErrorLogging<T extends ActionsModule>(actions: T): T {
  const wrapped: Record<string, unknown> = {};
  for (const [name, def] of Object.entries(actions)) {
    const action = def as {
      handler: (ctx: Ctx, args: never) => Promise<unknown>;
    };
    wrapped[name] = {
      ...def,
      handler: async (ctx: Ctx, args: never) => {
        try {
          return await action.handler(ctx, args);
        } catch (error) {
          const message =
            error instanceof Error ? error.message : String(error);
          const alreadyLogged =
            message.startsWith("AUTH_INVALID_CREDENTIALS") ||
            message.startsWith("AUTH_LOCKED") ||
            message.startsWith("AUTH_SETUP_CODE_REQUIRED") ||
            message.startsWith("This code is invalid or expired");
          const excluded =
            name === "reportClientError" ||
            name === "adminListErrorLogs" ||
            name === "adminClearErrorLogs";
          if (!alreadyLogged && !excluded) {
            const accessDenied =
              message.startsWith("Admin only") ||
              message.startsWith("Super-admin only") ||
              message.startsWith("Owner only");
            const sessionExpired = message === "AUTH_SESSION_EXPIRED";
            const antiBot = message.startsWith("Anti-bot check failed");
            /* Expected business/validation failures (a sentence the
               learner was meant to read) are warnings; technical
               failures are errors. */
            const technical =
              (error instanceof Error && error.name !== "Error") ||
              /failed query|no such table|sqlite|typeerror|referenceerror|fetch failed|network|timeout|econn|handle_cross_request|promise/i.test(
                message,
              );
            await recordErrorLog(ctx, {
              source:
                accessDenied || sessionExpired || antiBot ? "auth" : "server",
              level:
                accessDenied || sessionExpired || antiBot || !technical
                  ? "warn"
                  : "error",
              message: accessDenied
                ? "Admin access denied"
                : sessionExpired
                  ? "Session expired"
                  : antiBot
                    ? "Anti-bot check failed"
                    : message,
              code: accessDenied
                ? "ADMIN_ACCESS_DENIED"
                : sessionExpired
                  ? "AUTH_SESSION_EXPIRED"
                  : antiBot
                    ? "AUTH_ANTIBOT_FAILED"
                  : /^[A-Z][A-Z0-9_]{2,}(:|$)/.test(message)
                    ? message.split(":")[0]
                    : error instanceof Error
                      ? error.name
                      : "Error",
              action: name,
              context:
                error instanceof Error && error.stack
                  ? { detail: error.stack.split("\n").slice(0, 6).join("\n") }
                  : undefined,
            });
          }
          throw error;
        }
      },
    };
  }
  return wrapped as T;
}

export const Actions = withErrorLogging(rawActions);
