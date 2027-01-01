DROP TABLE IF EXISTS learner_state;
--> statement-breakpoint
DROP TABLE IF EXISTS tts_cache;
--> statement-breakpoint
DELETE FROM app_settings WHERE key IN ('voice', 'profile_encryption_key_v1', 'playlist_tracks_v1') OR key LIKE 'tts_usage_%';
