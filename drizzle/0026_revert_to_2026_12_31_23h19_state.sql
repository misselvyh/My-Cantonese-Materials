DROP TABLE IF EXISTS profiles;
--> statement-breakpoint
DROP TABLE IF EXISTS admin_account;
--> statement-breakpoint
DROP TABLE IF EXISTS password_reset_requests;
--> statement-breakpoint
DROP TABLE IF EXISTS auth_challenges;
--> statement-breakpoint
DELETE FROM learner_state WHERE viewer_key LIKE 'profile:%';
--> statement-breakpoint
DELETE FROM app_settings WHERE key = 'profile_encryption_key_v1';
