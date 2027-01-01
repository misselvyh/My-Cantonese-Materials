/* User accounts guard (Lam, 2027-01-01): registration / sign-in and
 * admin user management, removed during the share-cleanup, are
 * restored at her request (she cancelled that cleanup knowing the
 * public link may be blocked by content review again). This test
 * pins the restored surface so a later cleanup cannot silently
 * remove it again, and keeps the security invariants: PBKDF2
 * password hashes (100 000 iterations, the shared-link cap),
 * hashed session tokens, anti-bot challenges, encrypted personal
 * information, admin actions enforced server-side, and the setup
 * code present only as a hash.
 * Run: bun test client/src/accounts.test.ts */
import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

const root = join(import.meta.dir, "..", "..");
const legacy = readFileSync(join(root, "client/src/legacy.ts"), "utf8");
const app = readFileSync(join(root, "client/src/App.tsx"), "utf8");
const actions = readFileSync(join(root, "server/src/actions.ts"), "utf8");
const schema = readFileSync(join(root, "server/src/schema.ts"), "utf8");
const migrationNames = readdirSync(join(root, "drizzle"))
  .filter((f: string) => f.endsWith(".sql"))
  .sort();
const migrations = migrationNames.map((f: string) =>
  readFileSync(join(root, "drizzle", f), "utf8"),
);

describe("user accounts restored", () => {
  test("registration / sign-in actions exist and are wired in the client", () => {
    for (const name of [
      "getAuthChallenge",
      "registerProfile",
      "signIn",
      "signOut",
      "updateProfileInfo",
      "changePassword",
      "adminChangePassword",
      "requestPasswordReset",
      "resetPasswordWithCode",
      "resetAdminPasswordByOwner",
    ]) {
      expect(actions).toContain(`${name}: defineAction`);
      expect(app).toContain(`api.${name}`);
      expect(legacy).toContain(`services.${name}`);
    }
    // One form for everyone: username "admin" routes to the admin
    // account, any other username to a learner profile.
    expect(actions).toContain('usernameKey === "admin"');
    expect(legacy).toContain('id="signin-form"');
    expect(legacy).toContain('id="register-form"');
    expect(legacy).toContain('id="forgot-form"');
    expect(legacy).toContain('id="resetcode-form"');
    // Required personal information at registration.
    for (const field of ["gender", "birthDate", "nationality", "email"]) {
      expect(legacy).toContain(`name="${field}"`);
    }
    expect(legacy).toContain('type="password"');
    expect(legacy).toContain('autocomplete="username"');
  });

  test("admin user management exists (Admin → Users)", () => {
    for (const name of [
      "adminListProfiles",
      "adminDeleteProfile",
      "adminSetProfileRole",
      "adminIssueResetCode",
      "adminSaveEmail",
      "adminDismissResetRequest",
    ]) {
      expect(actions).toContain(`${name}: defineAction`);
      expect(app).toContain(`api.${name}`);
      expect(legacy).toContain(`services.${name}`);
    }
    expect(legacy).toContain('"users","users","adminTabUsers"');
    expect(legacy).toContain("function loadAdminUsers");
    // Every admin action goes through the server-side gate with the
    // session token (owner, admin account or promoted profile).
    expect(actions).not.toContain("await requireAdmin(ctx);");
    expect(actions).toContain("await requireAdmin(ctx, args.authToken)");
  });

  test("account progress is per profile; guests keep the device space", () => {
    expect(actions).toContain("`profile:${session.profile.id}`");
    expect(actions).toContain('"profile:admin"');
    expect(app).toContain("cantonese-learner-space");
    expect(app).toContain("cantonese-auth-token");
    // Backup includes the user accounts again.
    expect(actions).toContain("users: z.boolean().default(true)");
    expect(legacy).not.toContain("delete backup.users");
    expect(legacy).toContain('"users","backupSectionUsers"');
  });

  test("security invariants", () => {
    expect(actions).toContain("PBKDF2_ITERATIONS = 100_000");
    expect(actions).toContain("sessionTokenHash");
    expect(actions).toContain("authChallenges");
    expect(actions).toContain("profile_encryption_key_v1");
    expect(actions).toContain("AES-GCM");
    expect(actions).toContain("lockoutUpdate");
    expect(actions).toContain("DUMMY_PASSWORD_HASH");
    // Setup/recovery code: hash only, never the plaintext in source.
    expect(actions).toContain("ADMIN_SETUP_CODE_HASH");
    expect(actions).not.toMatch(/setupCode\s*=\s*"/);
    // No Google sign-in (removed at Lam's request, stays removed).
    expect(actions).not.toContain("google_sub");
    expect(legacy).not.toContain("accounts.google.com");
  });

  test("logout visible; anti-bot at registration only (Lam, 2027-01-01)", () => {
    // "Manque fonctionnalité logout / Retirer controle antibot
    // pour se logguer / Seulement à l'inscription / Controle
    // antibot ne fonctionne pas / Intégrer besoin au cycle."
    // Sign out: top bar on every tab + top of the Profile, one
    // shared action, token cleared from both storages.
    expect(app).toContain('id="sign-out-top"');
    expect(legacy).toContain("function signOutNow");
    expect(legacy).toContain("function renderSignOutTop");
    expect(legacy).toContain('class="account-bar"');
    expect(legacy).toContain('id="sign-out-btn"');
    expect(app).toContain("window.sessionStorage.removeItem(AUTH_TOKEN_KEY)");
    // Sign-in and password-reset request: no anti-bot anywhere
    // (form, client service, server action).
    const signinForm = legacy.slice(
      legacy.indexOf('id="signin-form"'),
      legacy.indexOf('id="register-form"'),
    );
    expect(signinForm).not.toContain("captchaFieldsHTML()");
    const forgotForm = legacy.slice(
      legacy.indexOf('id="forgot-form"'),
      legacy.indexOf('id="resetcode-form"'),
    );
    expect(forgotForm).not.toContain("captchaFieldsHTML()");
    const signInAction = actions.slice(
      actions.indexOf("signIn: defineAction"),
      actions.indexOf("signOut: defineAction"),
    );
    expect(signInAction).not.toContain("challengeId");
    expect(signInAction).not.toContain("verifyAuthChallenge");
    const resetAction = actions.slice(
      actions.indexOf("requestPasswordReset: defineAction"),
      actions.indexOf("resetPasswordWithCode: defineAction"),
    );
    expect(resetAction).not.toContain("challengeId");
    expect(resetAction).not.toContain("verifyAuthChallenge");
    // Registration keeps the anti-bot check, validated after the
    // cheap format checks so a typo does not consume it.
    const registerForm = legacy.slice(
      legacy.indexOf('id="register-form"'),
      legacy.indexOf('id="forgot-form"'),
    );
    expect(registerForm).toContain("captchaFieldsHTML()");
    const registerAction = actions.slice(
      actions.indexOf("registerProfile: defineAction"),
      actions.indexOf("signIn: defineAction"),
    );
    expect(registerAction).toContain("verifyAuthChallenge");
    expect(registerAction.indexOf("validateNewPassword")).toBeLessThan(
      registerAction.indexOf("verifyAuthChallenge"),
    );
    // Anti-bot reliability: refresh bound once per box, latest
    // load wins (no question/id mismatch), empty challenge never
    // submitted, local errors keep the current question.
    expect(legacy).toContain("captchaBound");
    expect(legacy).toContain("captchaSeq");
    expect(legacy).toContain("antiBotLoadFailed");
    expect(legacy).toContain("keepCaptcha");
  });

  test("schema and migration create the account tables", () => {
    for (const table of [
      "profiles",
      "adminAccount",
      "passwordResetRequests",
      "authChallenges",
    ]) {
      expect(schema).toContain(`export const ${table}`);
    }
    const restore =
      migrations[migrationNames.findIndex((n) => n.startsWith("0025"))] ?? "";
    for (const table of [
      "profiles",
      "admin_account",
      "password_reset_requests",
      "auth_challenges",
    ]) {
      expect(restore).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
    }
    // Rollback cancelled (Lam, 2027-01-01): 0026 dropped the account
    // tables, so a later migration must recreate every one of them.
    const dropIdx = migrationNames.findIndex((n) => n.startsWith("0026"));
    expect(dropIdx).toBeGreaterThan(-1);
    const afterDrop = migrations.slice(dropIdx + 1).join("\n");
    for (const table of [
      "profiles",
      "admin_account",
      "password_reset_requests",
      "auth_challenges",
    ]) {
      expect(afterDrop).toContain(`CREATE TABLE IF NOT EXISTS ${table}`);
    }
  });

  test("contact messages restored: footer Contact + Admin → Messages", () => {
    // Lam, 2027-01-01: "Il manque messages, Contact" — the contact
    // messaging left out of the accounts restoration is back.
    for (const name of [
      "sendContactMessage",
      "adminListContactMessages",
      "adminUpdateContactMessage",
    ]) {
      expect(actions).toContain(`${name}: defineAction`);
      expect(app).toContain(`api.${name}`);
      expect(legacy).toContain(`services.${name}`);
    }
    // Footer Contact, signed-in learners only (not the admin).
    expect(legacy).toContain('id="footer-contact"');
    expect(legacy).toContain('currentUser.id!=="admin"');
    expect(legacy).toContain('id="contact-form"');
    // Admin → Messages tab with read / unread / delete.
    expect(legacy).toContain('"messages","message","adminTabMessages"');
    expect(legacy).toContain("function loadAdminMessages");
    // Server-side guards: session required, anti-bot, rate limits,
    // encrypted subject/body, admin gate on reading.
    expect(actions).toContain("contactMessages");
    expect(schema).toContain("export const contactMessages");
    const contactMigration =
      migrations[migrationNames.findIndex((n) => n.startsWith("0028"))] ?? "";
    expect(contactMigration).toContain(
      "CREATE TABLE IF NOT EXISTS contact_messages",
    );
    // Backup carries the messages with the user accounts again.
    expect(actions).toContain("contactMessages:");
  });

  test("duels restored: asynchronous challenges between accounts", () => {
    // Lam, 2027-01-01: "Il manque les duels" — the duels left out
    // of the accounts restoration are back.
    for (const name of [
      "listDuels",
      "createDuel",
      "submitDuelScore",
      "cancelDuel",
    ]) {
      expect(actions).toContain(`${name}: defineAction`);
      expect(app).toContain(`api.${name}`);
      expect(legacy).toContain(`services.${name}`);
    }
    // Games tab section, refreshed on every opening, with the
    // explicit asynchronous wording in the three languages.
    expect(legacy).toContain('id="duels-box"');
    expect(legacy).toContain("function loadDuels");
    expect(legacy).toContain("Same 10 questions, each in your own time");
    expect(legacy).toContain("Mêmes 10 questions, chacun à son rythme");
    expect(legacy).toContain("function duelQuestions");
    expect(legacy).toContain("badgeCatDuels");
    // Server-side guards: signed-in session, admin is a participant,
    // one score submission per player, only username/avatar exposed.
    expect(actions).toContain("requireDuelSession");
    expect(actions).toContain('session.kind === "admin" ? "admin"');
    expect(actions).toContain("isNull(schema.duels.challengerScore)");
    expect(actions).toContain("isNull(schema.duels.opponentScore)");
    expect(schema).toContain("export const duels");
    const duelMigration =
      migrations[migrationNames.findIndex((n) => n.startsWith("0029"))] ?? "";
    expect(duelMigration).toContain("CREATE TABLE IF NOT EXISTS duels");
    // Backup carries the duels with the user accounts again, and
    // deleting an account deletes its duels.
    expect(actions).toContain("duels: !sections.users ? [] : duelRows.map");
    expect(actions).toContain("delete(schema.duels)");
  });

  test("Music lyrics modal unchanged: display, then edit / Bing + Add", () => {
    const modal = legacy.slice(
      legacy.indexOf('id="lyrics-panel"'),
      legacy.indexOf('id="lyrics-panel"') + 1400,
    );
    expect(modal.indexOf('id="lyrics-display"')).toBeGreaterThan(-1);
    expect(modal.indexOf('id="lyrics-admin"')).toBeGreaterThan(
      modal.indexOf('id="lyrics-display"'),
    );
    const admin = legacy.slice(legacy.indexOf("function renderLyricsAdmin"));
    expect(admin.indexOf("bingLyricsBtn(currentTitle,currentArtist")).toBeGreaterThan(-1);
    expect(admin.indexOf("bingLyricsBtn(currentTitle,currentArtist")).toBeLessThan(
      admin.indexOf('id="lyrics-add-open"'),
    );
  });

  test("admin panel: admin-rights accounts only, super-admin preconfigured (Lam, 2027-01-01)", () => {
    // "Panel Admin seulement visible et accessible pour
    // utilisateurs aux droits admin / Préconfigurer Super-admin."
    // Server gate: no owner bypass in requireAdmin; panel flag from
    // the session only, and the super-admin counts only once its
    // default password has been changed.
    const gate = actions.slice(
      actions.indexOf("async function requireAdmin"),
      actions.indexOf("async function requireSession"),
    );
    expect(gate).not.toContain("isOwner");
    expect(actions).toContain("isAdmin: sessionIsAdmin(session)");
    expect(actions).not.toContain(
      "Boolean(ctx.viewer?.isOwner) || sessionIsAdmin(session)",
    );
    expect(actions).toContain(
      'if (session.kind === "admin") return session.admin.isDefault !== 1;',
    );
    // Preconfigured super-admin: created on first load in every
    // copy (getState), flagged isSuperAdmin, permanent rights.
    expect(actions).toContain("const admin = await ensureAdminAccount(ctx, true);");
    expect(actions).toContain("isSuperAdmin: true");
    expect(actions).toContain(".onConflictDoNothing()");
    // Client: tab only with admin rights, direct open redirected to
    // the Profile sign-in, panel emptied, super-admin row without
    // grant/revoke/delete controls.
    expect(legacy).toContain("if(isAdmin) views.push(\"admin\");");
    expect(legacy).toContain('if(v==="admin"&&!isAdmin)');
    expect(legacy).toContain('u.id==="admin" ? "" :');
    expect(legacy).toContain('t("superAdmin")');
  });

  test("avatar selection at registration and in Profile (Lam, 2027-01-01)", () => {
    // "Il manque fonctionnalité sélection Avatar": one picker in
    // the registration form (hidden field submitted with the
    // account) and in the Profile (above the badges), persisted
    // per account incl. the admin account, shown in duels and
    // Admin messages.
    expect(legacy).toContain("function avatarPickerHTML");
    expect(legacy).toContain('"data-register-avatar"');
    expect(legacy).toContain('name="avatar"');
    expect(legacy).toContain('avatarPickerHTML(learner.avatar,"data-avatar")');
    expect(legacy).toContain('t("noAvatar")');
    expect(actions).toContain("avatar: args.avatar");
    expect(actions).toContain("await saveAdminAvatar(ctx, args.avatar)");
    expect(actions).toContain("avatar: await adminAvatar(ctx)");
    expect(actions).toContain("avatarById.get(row.profileId)");
    expect(legacy).toContain('avatarHTML(m.username, m.avatar, "user-avatar")');
  });

  test("automatic one-time-code email, no fake sender (Lam, 2027-01-01)", () => {
    // "Automatisation envoi one-time code ? (via un email non
    // existant ou mail type do-not-reply ?)": real provider send
    // (Brevo single verified sender / Resend verified domain),
    // configurable in Admin -> Users or Worker secrets, key
    // encrypted + write-only, manual admin code as fallback.
    for (const name of ["adminSaveEmailConfig", "adminTestEmail"]) {
      expect(actions).toContain(`${name}: defineAction`);
      expect(app).toContain(`api.${name}`);
      expect(legacy).toContain(`services.${name}`);
    }
    expect(actions).toContain("https://api.brevo.com/v3/smtp/email");
    expect(actions).toContain("https://api.resend.com/emails");
    expect(actions).toContain("email_provider_v1");
    expect(actions).toContain("apiKeyEnc");
    expect(actions).toContain("not_configured");
    expect(actions).toContain("issueResetCodeForProfile");
    expect(legacy).toContain('id="admin-email-config-form"');
    expect(legacy).toContain('t("emailAutoHint")');
    // No provider key or invented sender hardcoded anywhere.
    expect(actions).not.toMatch(/xkeysib-[A-Za-z0-9]/);
    expect(actions).not.toMatch(/re_[A-Za-z0-9]{16,}/);
    expect(actions).not.toContain("do-not-reply@my-cantonese");
  });

  test("long-scroll top/bottom navigation (Lam, 2027-01-01)", () => {
    // "optimiser défilement haut bas pour les longs scrolls":
    // floating buttons only on long pages, smooth scroll,
    // reduced-motion respected.
    expect(app).toContain("function ScrollNav");
    expect(app).toContain("Back to top");
    expect(app).toContain("Go to bottom");
    expect(app).toContain("prefers-reduced-motion");
  });

  test("random opponent, admins hidden, friends by username/email (Lam, 2027-01-01)", () => {
    for (const name of [
      "randomDuelOpponent",
      "sendFriendRequest",
      "respondFriendRequest",
      "removeFriend",
    ]) {
      expect(actions).toContain(`${name}: defineAction`);
      expect(app).toContain(`api.${name}`);
      expect(legacy).toContain(`services.${name}`);
    }
    // Admin/promoted accounts are never eligible opponents and
    // the full learner list is no longer exposed to the client.
    expect(actions).toContain("function eligibleOpponents");
    expect(actions).toContain("!p.isAdmin");
    expect(actions).toContain("randomOpponentFor");
    expect(actions).not.toContain("players: duelPlayerSchema.array()");
    expect(legacy).not.toContain("duelState.players");
    expect(legacy).not.toContain('id="duel-opponent"');
    // "Your opponent is..." + avatar/username/gender/nationality
    // badges in the three languages; friend choice only when the
    // friend list is not empty.
    expect(legacy).toContain("Your opponent is...");
    expect(legacy).toContain("Ton adversaire est...");
    expect(legacy).toContain("你嘅對手係...");
    expect(legacy).toContain("function opponentBadgesHTML");
    expect(legacy).toContain("genderLabel(player.gender)");
    expect(legacy).toContain("nationalityName(player.nationality)");
    expect(legacy).toContain("duelState.friends.length");
    expect(legacy).toContain('id="friend-add-form"');
    // Friends: email lookup by hash only, neutral response, no
    // email field in the friend view, schema + migrations.
    expect(actions).toContain("schema.profiles.emailKey");
    expect(actions).toContain("friendSchema");
    expect(schema).toContain("export const friendships");
    const friendMigration =
      migrations[migrationNames.findIndex((n) => n.startsWith("0030"))] ?? "";
    expect(friendMigration).toContain("CREATE TABLE IF NOT EXISTS friendships");
    expect(actions).toContain("friendships: !sections.users ? [] : friendshipRows.map");
    expect(actions).toContain("delete(schema.friendships)");
  });

  test("one-time super-admin recovery code (Lam, 2027-01-01)", () => {
    // Owner-only generation in Muse, hash-only storage, expiry,
    // single use; Cloudflare secret alternative; static setup
    // code demoted to first-configuration only.
    expect(actions).toContain("generateAdminRecoveryCode: defineAction");
    expect(app).toContain("api.generateAdminRecoveryCode");
    expect(legacy).toContain("services.generateAdminRecoveryCode");
    expect(actions).toContain("ADMIN_RECOVERY_TTL_MS");
    expect(actions).toContain("consumeAdminCode");
    expect(actions).toContain("__MCM_ADMIN_RECOVERY__");
    expect(actions).toContain("admin.isDefault === 1,");
    expect(actions).not.toContain("validSetupCode");
    const worker = readFileSync(
      join(root, "cloudflare/worker/index.ts"), "utf8");
    expect(worker).toContain("ADMIN_RECOVERY_CODE");
    const wrangler = readFileSync(
      join(root, "cloudflare/wrangler.toml"), "utf8");
    expect(wrangler).toContain("wrangler secret put ADMIN_RECOVERY_CODE");
    expect(legacy).toContain('id="owner-recovery-btn"');
    // Succinct descriptions only (Lam, 2027-01-01): no verbose
    // permission/owner/Muse explanations in the interface.
    expect(legacy).not.toContain("Only the owner of this Space");
    expect(legacy).not.toContain("Seule la propriétaire de cet Espace");
    expect(legacy).not.toContain("her own Muse");
    expect(legacy).not.toContain("dans son Muse");
  });
});

describe("roles + automatic one-time code (Lam, 2027-01-01)", () => {
  test("super-admin designates roles; plain admin cannot delete/promote", () => {
    expect(actions).toContain("adminSetProfileRole: defineAction");
    expect(app).toContain("api.adminSetProfileRole");
    expect(legacy).toContain("services.adminSetProfileRole");
    expect(actions).toContain("requireSuperAdmin");
    expect(actions).toContain(
      "Super-admin only: a plain admin cannot delete accounts or change roles.");
    expect(schema).toContain('isSuperAdmin: integer("is_super_admin")');
    expect(migrations.join("\n")).toContain("is_super_admin");
    const cfMigration = readFileSync(
      join(root,
        "cloudflare/migrations/0004_super_admin_and_reset_email_trace.sql"),
      "utf8");
    expect(cfMigration).toContain("is_super_admin");
    expect(cfMigration).toContain("email_status");
    const cfSchema = readFileSync(
      join(root, "cloudflare/worker/schema.ts"), "utf8");
    expect(cfSchema).toContain("is_super_admin");
    expect(cfSchema).toContain("email_status");
    /* Backup users section is super-admin only too. */
    expect(actions).toContain("actorIsSuperAdmin");
  });
  test("reset code emailed automatically on request, traced, hidden", () => {
    expect(schema).toContain('emailStatus: text("email_status")');
    expect(schema).toContain('emailError: text("email_error")');
    expect(actions).toContain('"emailed"');
    expect(actions).toContain("traceResetEmail");
    expect(actions).toContain("not_configured");
    expect(legacy).toContain("resetRequestEmailed");
    expect(legacy).toContain("codeEmailedNoDisplay");
    expect(legacy).not.toContain("data-toggle-admin");
  });
  test("manual code only on failed automatic send (Lam, 2027-01-01)", () => {
    // "peut être actionné manuellement en cas d'échec d'envoi
    // automatisé": explicit admin/super-admin action on the
    // failed request; automatic success refuses manual issuance
    // server-side and never shows the code.
    expect(actions).toContain("function manualResetCodeAvailable");
    expect(actions).toContain("manualResetCodeAvailable(active)");
    const start = actions.indexOf("adminIssueResetCode: defineAction");
    const end = actions.indexOf("adminSaveEmailConfig: defineAction");
    const manual = actions.slice(start, end);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    // Admin or super-admin only (requireAdmin covers both).
    expect(manual).toContain("await requireAdmin(ctx, args.authToken)");
    // No request / already emailed: refused, nothing generated.
    expect(manual).toContain("No password-reset request for this account");
    expect(manual).toContain(
      "already emailed automatically to the learner: manual issuance is only available when automatic sending fails");
    // The manual act itself sends nothing automatically: the code
    // comes back once with the ready-to-copy email data, and the
    // original failure trace is preserved on the new row.
    expect(manual).not.toContain("sendProviderEmail");
    expect(manual).toContain("emailSent: false");
    expect(manual).toContain("emailStatus: failureStatus");
    expect(manual).toContain("profileEmail");
    // Client mirror drives the single button (failed request row).
    expect(legacy).toContain("manualResetCodeAvailable(r)");
    expect(legacy.split('data-issue-code="').length - 1).toBe(1);
  });
});
