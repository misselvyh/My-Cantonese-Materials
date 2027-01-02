/* Error logs guard (Lam, 2027-01-02: "Dans panel admin ajouter
 * fonctionnalité pour visualiser les logs d'erreurs").
 * Pins: systematic masking (never a password, one-time code, API
 * key, session token or full user email in a log), filtering,
 * bounded retention, capture points (server wrapper, auth, email,
 * client/playlist/NMT reports, Worker), admin-only read/clear
 * enforced server-side, and the Admin → Error logs tab wiring
 * (search, source/level/period filters, pagination, copy detail,
 * clear with confirmation) in EN/FR/中文.
 * Run: bun test client/src/error-logs.test.ts */
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  ERROR_LOG_MAX_AGE_MS,
  ERROR_LOG_MAX_ROWS,
  errorLogIdsToPurge,
  maskSensitiveText,
  matchesErrorLogFilter,
  sanitizeErrorLog,
} from "../../server/src/error-log";

const root = join(import.meta.dir, "..", "..");
const read = (rel: string) => readFileSync(join(root, rel), "utf8");
const legacy = read("client/src/legacy.ts");
const app = read("client/src/App.tsx");
const actions = read("server/src/actions.ts");
const schema = read("server/src/schema.ts");
const worker = read("cloudflare/worker/index.ts");
const cfSchema = read("cloudflare/worker/schema.ts");

describe("error log masking", () => {
  test("emails, passwords, codes, keys and tokens never survive", () => {
    const masked = maskSensitiveText(
      "login failed for lam.vo@example.com password=hunter2 " +
        "code: ABCD1234 api_key=xkeysib-secretvalue " +
        "Authorization: Bearer abcdefghijklmnopqrstuvwxyz " +
        "https://x.test/reset?token=supersecret&lang=fr " +
        "session 0123456789abcdef0123456789abcdef01234567",
    );
    expect(masked).not.toContain("lam.vo@example.com");
    expect(masked).toContain("***@example.com");
    expect(masked).not.toContain("hunter2");
    expect(masked).not.toContain("ABCD1234");
    expect(masked).not.toContain("xkeysib-secretvalue");
    expect(masked).not.toContain("abcdefghijklmnopqrstuvwxyz");
    expect(masked).not.toContain("supersecret");
    expect(masked).not.toContain("0123456789abcdef0123456789abcdef");
  });

  test("structured context drops sensitive keys entirely", () => {
    const entry = sanitizeErrorLog({
      source: "email",
      level: "error",
      message: "send failed for someone@example.org",
      code: "EMAIL_HTTP_401",
      action: "sendProviderEmail",
      context: {
        provider: "brevo",
        password: "hunter2",
        apiKey: "xkeysib-nope",
        email: "someone@example.org",
        nested: { token: "abc", httpStatus: 401 },
      },
    });
    const stored = JSON.stringify(entry);
    expect(stored).not.toContain("hunter2");
    expect(stored).not.toContain("xkeysib-nope");
    expect(stored).not.toContain("someone@example.org");
    expect(entry.context).toContain("brevo");
    expect(entry.context).toContain("401");
    expect(entry.fingerprint).toHaveLength(8);
  });

  test("identical failures share a fingerprint (de-duplication)", () => {
    const a = sanitizeErrorLog({
      source: "auth", level: "warn",
      message: "Sign-in failed: AUTH_INVALID_CREDENTIALS",
      code: "AUTH_INVALID_CREDENTIALS", action: "signIn",
    });
    const b = sanitizeErrorLog({
      source: "auth", level: "warn",
      message: "Sign-in failed: AUTH_INVALID_CREDENTIALS",
      code: "AUTH_INVALID_CREDENTIALS", action: "signIn",
    });
    expect(a.fingerprint).toBe(b.fingerprint);
  });
});

describe("error log filters and retention", () => {
  const row = {
    source: "email", level: "error",
    message: "Email send failed (brevo): HTTP 401",
    code: "EMAIL_HTTP_401", action: "sendProviderEmail",
    page: "", context: '{"provider":"brevo"}',
    updatedAtMs: 1_000_000,
  };
  test("source / level / period / search filters", () => {
    expect(matchesErrorLogFilter(row, {})).toBe(true);
    expect(matchesErrorLogFilter(row, { source: "email" })).toBe(true);
    expect(matchesErrorLogFilter(row, { source: "auth" })).toBe(false);
    expect(matchesErrorLogFilter(row, { level: "warn" })).toBe(false);
    expect(matchesErrorLogFilter(row, { query: "brevo" })).toBe(true);
    expect(matchesErrorLogFilter(row, { query: "EMAIL_HTTP" })).toBe(true);
    expect(matchesErrorLogFilter(row, { query: "resend" })).toBe(false);
    expect(matchesErrorLogFilter(row, { sinceMs: 2_000_000 })).toBe(false);
    expect(matchesErrorLogFilter(row, { sinceMs: 500_000 })).toBe(true);
  });

  test("retention keeps the 500 most recent and 30 days at most", () => {
    const now = 100 * 24 * 3600_000;
    const rows = Array.from({ length: 520 }, (_, i) => ({
      id: `id-${i}`,
      updatedAtMs: now - i * 1000,
    }));
    rows.push({ id: "ancient", updatedAtMs: now - ERROR_LOG_MAX_AGE_MS - 1 });
    const purge = errorLogIdsToPurge(rows, now);
    expect(purge).toContain("ancient");
    expect(purge).toContain(`id-${ERROR_LOG_MAX_ROWS}`);
    expect(purge).not.toContain("id-0");
    expect(rows.length - purge.length).toBe(ERROR_LOG_MAX_ROWS);
  });
});

describe("error log capture and access (source guards)", () => {
  test("table exists in Muse schema, Cloudflare repair and migrations", () => {
    expect(schema).toContain('"error_logs"');
    expect(cfSchema).toContain("error_logs:");
    expect(read("drizzle/0032_error_logs.sql")).toContain(
      "CREATE TABLE IF NOT EXISTS error_logs",
    );
    expect(read("cloudflare/migrations/0005_error_logs.sql")).toContain(
      "CREATE TABLE IF NOT EXISTS error_logs",
    );
  });

  test("actions: bounded client report, admin-only list and clear", () => {
    for (const name of [
      "reportClientError",
      "adminListErrorLogs",
      "adminClearErrorLogs",
    ]) {
      expect(actions).toContain(`${name}: defineAction`);
      expect(app).toContain(`api.${name}`);
      expect(legacy).toContain(`services.${name}`);
    }
    // Client reports cannot spoof server/auth/email sources.
    expect(actions).toContain(
      'source: z.enum(["client", "playlist", "nmt", "lyrics"])',
    );
    expect(actions).toContain("ERROR_LOG_CLIENT_MAX_PER_MINUTE");
    // Read / clear go through the admin gate, server-side.
    const list = actions.slice(actions.indexOf("adminListErrorLogs:"));
    expect(list.slice(0, 2500)).toContain("requireAdmin");
    const clear = actions.slice(actions.indexOf("adminClearErrorLogs:"));
    expect(clear.slice(0, 1200)).toContain("requireAdmin");
  });

  test("capture: server wrapper, auth, email, client, playlist, NMT, Worker", () => {
    expect(actions).toContain("withErrorLogging(rawActions)");
    expect(actions).toContain('source: "auth"');
    expect(actions).toContain("AUTH_RESET_CODE_INVALID");
    expect(actions).toContain('source: "email"');
    expect(legacy).toContain('window.addEventListener("error"');
    expect(legacy).toContain('window.addEventListener("unhandledrejection"');
    expect(legacy).toContain('reportClientErrorLog("playlist"');
    expect(legacy).toContain('reportClientErrorLog("nmt"');
    expect(worker).toContain("recordWorkerErrorLog");
    expect(worker).toContain('source: "nmt"');
    // Auth/email capture never passes the identifier or the code.
    expect(actions).not.toContain("identifier: identifier");
  });

  test("admin tab: search, filters, detail, copy, clear, load more", () => {
    expect(legacy).toContain('["logs","alert","adminTabLogs"]');
    expect(legacy).toContain("function loadAdminErrorLogs()");
    for (const id of [
      "admin-logs-search",
      "admin-logs-source",
      "admin-logs-level",
      "admin-logs-period",
      "admin-logs-clear",
      "admin-logs-more",
    ]) {
      expect(legacy).toContain(id);
    }
    expect(legacy).toContain("data-logs-copy");
    expect(legacy).toContain("logsClearConfirm");
    // Only the search bar is sticky, like every other tab.
    expect(legacy).toContain(
      "'<div class=\"sticky-search admin-searchbar\">'\n    +'<label class=\"admin-search-field\">'\n    +'<input type=\"search\" id=\"admin-logs-search\"",
    );
    // Trilingual labels.
    for (const label of [
      "Error logs",
      "Logs d'erreurs",
      "錯誤日誌",
    ]) {
      expect(legacy).toContain(label);
    }
  });
});
