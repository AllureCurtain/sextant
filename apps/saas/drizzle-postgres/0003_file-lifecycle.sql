ALTER TABLE "user_file" ADD COLUMN "status" text DEFAULT 'ready' NOT NULL;--> statement-breakpoint
ALTER TABLE "user_file" ADD COLUMN "updated_at" bigint DEFAULT 0 NOT NULL;