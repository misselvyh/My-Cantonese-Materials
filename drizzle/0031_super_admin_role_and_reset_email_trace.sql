ALTER TABLE profiles ADD COLUMN is_super_admin INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE password_reset_requests ADD COLUMN email_status TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE password_reset_requests ADD COLUMN email_error TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE password_reset_requests ADD COLUMN email_sent_at INTEGER;
