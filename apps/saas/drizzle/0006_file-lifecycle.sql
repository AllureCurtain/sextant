ALTER TABLE `user_file` ADD `status` text DEFAULT 'ready' NOT NULL;--> statement-breakpoint
ALTER TABLE `user_file` ADD `updated_at` integer DEFAULT 0 NOT NULL;