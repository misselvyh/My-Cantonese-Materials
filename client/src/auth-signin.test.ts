/* Sign-in by username OR email + generic auth errors (Lam,
 * 2027-01-02): the identifier field accepts either, case-
 * insensitive, for learners and admins; every failure is the same
 * generic code whether the account exists or not (anti-
 * enumeration), the progressive lockout still applies per account,
 * and the client localises codes — raw technical errors (the
 * Cloudflare cross-request promise text) never reach the form.
 * Run: bun test client/src/auth-signin.test.ts */
import { describe, expect, test } from "bun:test";
import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Actions } from "../../server/src/actions";

const root = join(import.meta.dir, "..", "..");

type Handler = (c: never, a: unknown) => Promise<never>;
const call = (name: string, ctx: never, args: unknown) =>
  (Actions as unknown as Record<string, { handler: Handler }>)[name]!.handler(
    ctx,
    args,
  );

function freshDb() {
  const sqlite = new Database(":memory:");
  for (const file of readdirSync(join(root, "drizzle"))
    .filter((f) => f.endsWith(".sql"))
    .sort()) {
    sqlite.exec(
      readFileSync(join(root, "drizzle", file), "utf8").replace(
        /-->\s*statement-breakpoint/g,
        "",
      ),
    );
  }
  const db = drizzle(sqlite);
  const ctx = {
    viewer: null,
    db: () => db,
    blobs: { put: async () => {}, getUrl: async (k: string) => k },
    inference: {
      complete: async () => {
        throw new Error("no inference in tests");
      },
    },
  } as never;
  return { sqlite, ctx };
}

async function register(ctx: never) {
  const challenge = (await call("getAuthChallenge", ctx, {})) as {
    challengeId: string;
    question: string;
  };
  const nums = challenge.question.match(/\d+/g)!.map(Number);
  const answer = challenge.question.includes("+")
    ? nums[0]! + nums[1]!
    : challenge.question.includes("×")
      ? nums[0]! * nums[1]!
      : nums[0]! - nums[1]!;
  return call("registerProfile", ctx, {
    username: "LamTest",
    password: "cantonese2027",
    gender: "female",
    birthDate: "1990-01-21",
    nationality: "French",
    email: "Lam.Test@Example.com",
    avatar: -1,
    challengeId: challenge.challengeId,
    challengeAnswer: String(answer),
  }) as Promise<{ token: string; user: { username: string } }>;
}

const signIn = (ctx: never, username: string, password: string) =>
  call("signIn", ctx, { username, password, setupCode: "" }) as Promise<{
    token: string;
    isAdmin: boolean;
    user: { username: string };
  }>;

async function failure(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
  throw new Error("expected sign-in to fail");
}

describe("sign-in by username or email", () => {
  test("username, email, and case variants all sign in", async () => {
    const { ctx } = freshDb();
    await register(ctx);
    for (const identifier of [
      "LamTest",
      "lamtest",
      "LAMTEST",
      "lam.test@example.com",
      "Lam.Test@Example.COM",
      "  lam.test@example.com  ",
    ]) {
      const res = await signIn(ctx, identifier, "cantonese2027");
      expect(res.token).toBeTruthy();
      expect(res.user.username).toBe("LamTest");
      expect(res.isAdmin).toBe(false);
    }
  });

  test("promoted admin profile signs in by email with admin rights", async () => {
    const { sqlite, ctx } = freshDb();
    await register(ctx);
    sqlite.exec("UPDATE profiles SET is_admin = 1");
    const res = await signIn(ctx, "lam.test@example.com", "cantonese2027");
    expect(res.isAdmin).toBe(true);
  });

  test("unknown account and wrong password fail identically (anti-enumeration)", async () => {
    const { ctx } = freshDb();
    await register(ctx);
    const wrongPassword = await failure(
      signIn(ctx, "LamTest", "wrong-password1"),
    );
    const unknownUser = await failure(
      signIn(ctx, "nobody-here", "wrong-password1"),
    );
    const unknownEmail = await failure(
      signIn(ctx, "nobody@example.com", "wrong-password1"),
    );
    const wrongPasswordByEmail = await failure(
      signIn(ctx, "lam.test@example.com", "wrong-password1"),
    );
    expect(wrongPassword).toBe("AUTH_INVALID_CREDENTIALS");
    expect(unknownUser).toBe(wrongPassword);
    expect(unknownEmail).toBe(wrongPassword);
    expect(wrongPasswordByEmail).toBe(wrongPassword);
  });

  test("progressive lockout applies across username and email attempts", async () => {
    const { ctx } = freshDb();
    await register(ctx);
    for (let i = 0; i < 5; i++) {
      await failure(
        signIn(
          ctx,
          i % 2 ? "lam.test@example.com" : "LamTest",
          "wrong-password1",
        ),
      );
    }
    const locked = await failure(signIn(ctx, "LamTest", "cantonese2027"));
    expect(locked).toMatch(/^AUTH_LOCKED:\d+$/);
  });
});

describe("generic localised auth errors in the client", () => {
  const legacy = readFileSync(join(root, "client/src/legacy.ts"), "utf8");
  const actions = readFileSync(
    join(root, "server/src/actions.ts"),
    "utf8",
  );

  test("label and messages exist in EN/FR/中文", () => {
    for (const text of [
      "Username or email",
      "Nom d'utilisateur ou e-mail",
      "用戶名或電郵",
      "Incorrect username/email or password.",
      "mot de passe incorrect",
      "用戶名／電郵或密碼唔啱",
      "Your session has expired. Sign in again.",
      "Ta session a expiré. Reconnecte-toi.",
      "你嘅登入已經過期，請重新登入。",
    ]) {
      expect(legacy).toContain(text);
    }
    expect(legacy).toContain('t("usernameOrEmail")');
  });

  test("sign-in failures go through the generic mapper; admin email path exists server-side", () => {
    expect(legacy).toContain("function authErrorText(err)");
    expect(legacy).toContain("authErrorText(err)");
    // Unknown/technical errors become the generic server message.
    expect(legacy).toContain('return t("authServerError")');
    expect(actions).toContain("AUTH_SESSION_EXPIRED");
    expect(actions).toContain("AUTH_SETUP_CODE_REQUIRED");
    expect(actions).toContain("findProfileByIdentifier");
    expect(actions).toContain("sha256Hex(normalizeEmail(trimmed))");
    expect(actions).not.toContain("Incorrect username or password.");
  });
});
