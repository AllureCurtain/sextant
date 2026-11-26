CREATE TABLE `checkout_request` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`request_key` text NOT NULL,
	`order_id` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`order_id`) REFERENCES `billing_order`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `checkout_request_user_key` ON `checkout_request` (`user_id`,`request_key`);--> statement-breakpoint
ALTER TABLE `billing_order` ADD `checkout_expires_at` integer;
--> statement-breakpoint
INSERT INTO checkout_request (id,user_id,request_key,order_id)
SELECT 'checkout:' || id,user_id,request_key,id FROM billing_order WHERE user_id IS NOT NULL;
