/* Error log (Admin → Error logs, Lam 2027-01-02).
 *
 * Pure helpers shared by the Muse actions, the Cloudflare Worker
 * dispatch and the unit tests: sources/levels, systematic masking
 * at write time, fingerprinting for de-duplication / anti-spam,
 * filtering and bounded retention.
 *
 * Privacy rule (absolute): a log row must never contain a
 * password, a one-time code, an API key, a session token, a full
 * user email address or other personal data. Every free-text
 * field passes through maskSensitiveText() before storage, and
 * structured context drops sensitive keys entirely. Callers also
 * only ever pass non-personal context (action name, page/view,
 * error code, provider, account kind — never an identifier). */

export const ERROR_LOG_SOURCES = [
  "server",
  "client",
  "auth",
  "email",
  "nmt",
  "playlist",
  "lyrics",
] as const;
export type ErrorLogSource = (typeof ERROR_LOG_SOURCES)[number];

export const ERROR_LOG_LEVELS = ["info", "warn", "error"] as const;
export type ErrorLogLevel = (typeof ERROR_LOG_LEVELS)[number];

/** Retention: at most the 500 most recent events, none older
 * than 30 days. Purged on every write (and on admin read). */
export const ERROR_LOG_MAX_ROWS = 500;
export const ERROR_LOG_MAX_AGE_MS = 30 * 24 * 3600_000;
/** Client reports are de-duplicated inside this window and the
 * whole client-report endpoint is capped per minute, so a broken
 * or hostile client cannot flood the table. */
export const ERROR_LOG_DEDUPE_WINDOW_MS = 10 * 60_000;
export const ERROR_LOG_CLIENT_MAX_PER_MINUTE = 30;

export interface ErrorLogInput {
  source: ErrorLogSource;
  level: ErrorLogLevel;
  message: string;
  code?: string;
  action?: string;
  page?: string;
  context?: Record<string, unknown> | string;
}

export interface SanitizedErrorLog {
  source: ErrorLogSource;
  level: ErrorLogLevel;
  message: string;
  code: string;
  action: string;
  page: string;
  context: string;
  fingerprint: string;
}

const SENSITIVE_KEY =
  /(pass(word|wd)?|pwd|secret|token|api[-_]?key|authorization|cookie|session|setup[-_]?code|recovery[-_]?code|one[-_]?time|otp|code|email|username|birth|nationality|gender)/i;

/** Mask anything that could be a secret or personal data in a
 * free-text string. Applied to every stored field, including
 * messages coming from providers / browsers / stack traces. */
export function maskSensitiveText(raw: string): string {
  let text = String(raw ?? "");
  // Email addresses: keep only the domain (useful to spot a
  // provider/domain problem, never identifies the learner).
  text = text.replace(
    /[A-Za-z0-9._%+-]+@([A-Za-z0-9.-]+\.[A-Za-z]{2,})/g,
    "***@$1",
  );
  // Bearer / Basic credentials and provider key shapes.
  text = text.replace(/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, "$1 ***");
  // key=value / key: value secrets (password, token, code, …).
  text = text.replace(
    /\b(password|passwd|pwd|secret|token|api[-_]?key|authorization|cookie|session[-_]?token|setup[-_]?code|recovery[-_]?code|one[-_]?time[-_]?code|otp|code)\b(\s*[:=]\s*)("[^"]*"|'[^']*'|[^\s,;}&]+)/gi,
    "$1$2***",
  );
  text = text.replace(
    /\b(sk-[A-Za-z0-9_-]{8,}|xkeysib-[A-Za-z0-9_-]+|re_[A-Za-z0-9_-]{8,}|gh[pousr]_[A-Za-z0-9_-]{8,})\b/g,
    "***",
  );
  // JWTs.
  text = text.replace(
    /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g,
    "***",
  );
  // Sensitive URL query parameters.
  text = text.replace(
    /([?&](?:password|passwd|pwd|secret|token|api[-_]?key|code|otp|session|auth)[^=&#]*=)[^&#\s]*/gi,
    "$1***",
  );
  // Long opaque blobs (session tokens, hashes, base64 payloads).
  text = text.replace(/\b[A-Fa-f0-9]{32,}\b/g, "***");
  text = text.replace(/\b[A-Za-z0-9+/=_-]{48,}\b/g, "***");
  return text;
}

function sanitizeContextValue(value: unknown, depth: number): unknown {
  if (depth > 3) return "***";
  if (typeof value === "string")
    return maskSensitiveText(value).slice(0, 500);
  if (typeof value === "number" || typeof value === "boolean")
    return value;
  if (value === null || value === undefined) return null;
  if (Array.isArray(value))
    return value.slice(0, 10).map((v) => sanitizeContextValue(v, depth + 1));
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, v] of Object.entries(
      value as Record<string, unknown>,
    ).slice(0, 20)) {
      if (SENSITIVE_KEY.test(key)) continue; // dropped, not masked
      out[key.slice(0, 60)] = sanitizeContextValue(v, depth + 1);
    }
    return out;
  }
  return maskSensitiveText(String(value)).slice(0, 200);
}

export function sanitizeErrorContext(
  context: ErrorLogInput["context"],
): string {
  if (!context) return "";
  if (typeof context === "string")
    return maskSensitiveText(context).slice(0, 2000);
  try {
    return JSON.stringify(sanitizeContextValue(context, 0)).slice(0, 2000);
  } catch {
    return "";
  }
}

/** Stable short fingerprint (FNV-1a) of source+level+code+action+
 * message: identical failures inside the dedupe window bump the
 * occurrence counter instead of adding rows. */
export function errorLogFingerprint(parts: {
  source: string;
  level: string;
  code: string;
  action: string;
  message: string;
}): string {
  const raw = [parts.source, parts.level, parts.code, parts.action, parts.message]
    .join("\n")
    .slice(0, 2000);
  let hash = 0x811c9dc5;
  for (let i = 0; i < raw.length; i++) {
    hash ^= raw.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function sanitizeErrorLog(input: ErrorLogInput): SanitizedErrorLog {
  const source = (ERROR_LOG_SOURCES as readonly string[]).includes(
    input.source,
  )
    ? input.source
    : "server";
  const level = (ERROR_LOG_LEVELS as readonly string[]).includes(input.level)
    ? input.level
    : "error";
  const message =
    maskSensitiveText(input.message || "Unknown error").trim().slice(0, 500) ||
    "Unknown error";
  const code = maskSensitiveText(input.code ?? "")
    .trim()
    .slice(0, 80)
    .replace(/[^A-Za-z0-9_.:-]/g, "_");
  const action = maskSensitiveText(input.action ?? "")
    .trim()
    .slice(0, 80)
    .replace(/[^A-Za-z0-9_.:/-]/g, "_");
  const page = maskSensitiveText(input.page ?? "").trim().slice(0, 120);
  return {
    source,
    level,
    message,
    code,
    action,
    page,
    context: sanitizeErrorContext(input.context),
    fingerprint: errorLogFingerprint({ source, level, code, action, message }),
  };
}

export interface ErrorLogFilter {
  source?: string;
  level?: string;
  query?: string;
  /** Only events at/after this epoch ms (period filter). */
  sinceMs?: number;
}

export interface ErrorLogRowLike {
  source: string;
  level: string;
  message: string;
  code: string;
  action: string;
  page: string;
  context: string;
  updatedAtMs: number;
}

export function matchesErrorLogFilter(
  row: ErrorLogRowLike,
  filter: ErrorLogFilter,
): boolean {
  if (filter.source && filter.source !== "all" && row.source !== filter.source)
    return false;
  if (filter.level && filter.level !== "all" && row.level !== filter.level)
    return false;
  if (filter.sinceMs && row.updatedAtMs < filter.sinceMs) return false;
  const q = (filter.query ?? "").trim().toLowerCase();
  if (q) {
    const haystack = [row.message, row.code, row.action, row.page, row.context]
      .join("\n")
      .toLowerCase();
    if (!haystack.includes(q)) return false;
  }
  return true;
}

/** Ids to purge for bounded retention: everything older than the
 * max age, plus everything beyond the newest maxRows. Rows are
 * given newest-first (by last occurrence). */
export function errorLogIdsToPurge<T extends { id: string; updatedAtMs: number }>(
  rowsNewestFirst: T[],
  nowMs: number,
  maxRows = ERROR_LOG_MAX_ROWS,
  maxAgeMs = ERROR_LOG_MAX_AGE_MS,
): string[] {
  const purge: string[] = [];
  rowsNewestFirst.forEach((row, index) => {
    if (index >= maxRows || nowMs - row.updatedAtMs > maxAgeMs)
      purge.push(row.id);
  });
  return purge;
}
