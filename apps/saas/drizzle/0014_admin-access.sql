CREATE TABLE `admin_api_key` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`name` text NOT NULL,
	`key_hash` text NOT NULL,
	`scopes` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`revoked_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);--> statement-breakpoint
CREATE UNIQUE INDEX `admin_api_key_key_hash_unique` ON `admin_api_key` (`key_hash`);--> statement-breakpoint
CREATE INDEX `admin_key_owner_idx` ON `admin_api_key` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `admin_audit_log` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_id` text NOT NULL,
	`key_id` text,
	`channel` text NOT NULL,
	`operation` text NOT NULL,
	`outcome` text NOT NULL,
	`request_id` text NOT NULL,
	`created_at` integer NOT NULL
);--> statement-breakpoint
CREATE INDEX `admin_audit_time_idx` ON `admin_audit_log` (`created_at`,`id`);
