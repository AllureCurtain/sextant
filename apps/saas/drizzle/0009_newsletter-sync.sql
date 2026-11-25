ALTER TABLE newsletter_subscriber ADD COLUMN sync_provider text NOT NULL DEFAULT 'local';
--> statement-breakpoint
ALTER TABLE newsletter_subscriber ADD COLUMN sync_target text NOT NULL DEFAULT 'local';
--> statement-breakpoint
ALTER TABLE newsletter_subscriber ADD COLUMN sync_version integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE newsletter_subscriber ADD COLUMN sync_status text NOT NULL DEFAULT 'synced';
--> statement-breakpoint
ALTER TABLE newsletter_subscriber ADD COLUMN sync_attempts integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE newsletter_subscriber ADD COLUMN sync_available_at integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE newsletter_subscriber ADD COLUMN sync_lease_until integer NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE newsletter_subscriber ADD COLUMN sync_lease text;
--> statement-breakpoint
ALTER TABLE newsletter_subscriber ADD COLUMN sync_remote_status text;
--> statement-breakpoint
CREATE INDEX newsletter_sync_due ON newsletter_subscriber (sync_status, sync_available_at);
