DROP TABLE IF EXISTS profiles;
--> statement-breakpoint
DROP TABLE IF EXISTS admin_account;
--> statement-breakpoint
DROP TABLE IF EXISTS password_reset_requests;
--> statement-breakpoint
DROP TABLE IF EXISTS auth_challenges;
--> statement-breakpoint
DROP TABLE IF EXISTS contact_messages;
--> statement-breakpoint
DROP TABLE IF EXISTS duels;
--> statement-breakpoint
DELETE FROM learner_state WHERE viewer_key LIKE 'profile:%';
