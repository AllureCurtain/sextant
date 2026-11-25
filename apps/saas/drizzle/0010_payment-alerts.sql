CREATE TABLE `payment_alert` (
	`id` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`target` text NOT NULL,
	`product_name` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`currency` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL,
	`available_at` integer NOT NULL,
	`lease_until` integer DEFAULT 0 NOT NULL,
	`lease` text,
	`error` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `settled_payment`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `payment_alert_due_idx` ON `payment_alert` (`status`,`available_at`);
