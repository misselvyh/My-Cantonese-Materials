-- Roles (Lam, 2027-01-01): a super-admin designates users as
-- super-admin or admin; a plain admin can neither delete an
-- account nor promote anyone. is_super_admin=1 implies admin
-- rights (is_admin is kept at 1 alongside it).
-- One-time code (Lam, 2027-01-01): automatic email on the
-- learner's request, with the delivery outcome traced here so a
-- failure is visible in Admin -> Users and the manual issuance
-- stays a fallback only.
-- Applied by the GitHub Actions workflow before the new Worker
-- deploys; the Worker also self-repairs these columns at runtime
-- (cloudflare/worker/schema.ts) if migrations were skipped.
ALTER TABLE profiles ADD COLUMN is_super_admin INTEGER NOT NULL DEFAULT 0;
ALTER TABLE password_reset_requests ADD COLUMN email_status TEXT NOT NULL DEFAULT '';
ALTER TABLE password_reset_requests ADD COLUMN email_error TEXT NOT NULL DEFAULT '';
ALTER TABLE password_reset_requests ADD COLUMN email_sent_at INTEGER;
