ALTER TABLE media_assets ADD COLUMN upload_key TEXT;
--> statement-breakpoint
ALTER TABLE media_assets ADD COLUMN content_hash TEXT;
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS media_upload_key ON media_assets(user_id,upload_key) WHERE upload_key IS NOT NULL;
--> statement-breakpoint
ALTER TABLE render_jobs ADD COLUMN final_lease_id TEXT;
