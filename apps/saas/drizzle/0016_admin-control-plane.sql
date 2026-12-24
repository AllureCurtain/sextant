ALTER TABLE `admin_api_key` ADD `last_used_at` integer;--> statement-breakpoint
ALTER TABLE `admin_audit_log` ADD `target_type` text;--> statement-breakpoint
ALTER TABLE `admin_audit_log` ADD `target_id` text;--> statement-breakpoint
ALTER TABLE `admin_audit_log` ADD `reason` text;--> statement-breakpoint
ALTER TABLE `admin_audit_log` ADD `before_json` text;--> statement-breakpoint
ALTER TABLE `admin_audit_log` ADD `after_json` text;--> statement-breakpoint
ALTER TABLE `admin_audit_log` ADD `idempotency_key` text;--> statement-breakpoint
ALTER TABLE `admin_audit_log` ADD `approval_id` text;--> statement-breakpoint
CREATE INDEX `admin_audit_actor_time_idx` ON `admin_audit_log` (`actor_id`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `admin_audit_target_time_idx` ON `admin_audit_log` (`target_type`,`target_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `admin_audit_op_time_idx` ON `admin_audit_log` (`operation`,`created_at`);--> statement-breakpoint
ALTER TABLE `api_key` ADD `scopes` text;--> statement-breakpoint
CREATE TABLE `admin_idempotency` (
	`id` text PRIMARY KEY NOT NULL,
	`actor_id` text NOT NULL,
	`operation` text NOT NULL,
	`idempotency_key` text NOT NULL,
	`payload_hash` text NOT NULL,
	`status` text NOT NULL CHECK (`status` IN ('in_progress','completed','failed')),
	`response_status` integer,
	`response_json` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`expires_at` integer NOT NULL
);--> statement-breakpoint
CREATE UNIQUE INDEX `admin_idempotency_scope_unique` ON `admin_idempotency` (`actor_id`,`operation`,`idempotency_key`);--> statement-breakpoint
CREATE INDEX `admin_idempotency_expires_idx` ON `admin_idempotency` (`expires_at`);--> statement-breakpoint
CREATE TABLE `admin_approval` (
	`id` text PRIMARY KEY NOT NULL,
	`operation` text NOT NULL,
	`risk_tier` text NOT NULL CHECK (`risk_tier` IN ('L2','L3')),
	`target_type` text NOT NULL,
	`target_id` text NOT NULL,
	`payload_json` text NOT NULL,
	`payload_hash` text NOT NULL,
	`reason` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL CHECK (`status` IN ('pending','approved','rejected','expired','executing','executed','failed')),
	`requester_id` text NOT NULL,
	`requester_key_id` text,
	`requester_channel` text NOT NULL CHECK (`requester_channel` IN ('session','api','mcp')),
	`idempotency_key` text,
	`reviewer_id` text,
	`review_note` text,
	`reviewed_at` integer,
	`execution_lease` text,
	`execution_lease_until` integer,
	`executed_at` integer,
	`result_json` text,
	`error_text` text,
	`expires_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CHECK (`reviewer_id` IS NULL OR `requester_channel` IN ('api','mcp') OR `reviewer_id` <> `requester_id`)
);--> statement-breakpoint
CREATE INDEX `admin_approval_status_created_idx` ON `admin_approval` (`status`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `admin_approval_requester_idx` ON `admin_approval` (`requester_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `admin_approval_target_idx` ON `admin_approval` (`target_type`,`target_id`,`status`);--> statement-breakpoint
CREATE INDEX `admin_approval_expires_idx` ON `admin_approval` (`status`,`expires_at`);--> statement-breakpoint
CREATE INDEX `admin_approval_idem_idx` ON `admin_approval` (`requester_id`,`operation`,`idempotency_key`);--> statement-breakpoint
CREATE TABLE `app_setting` (
	`key` text PRIMARY KEY NOT NULL,
	`value_json` text NOT NULL,
	`version` integer DEFAULT 1 NOT NULL CHECK (`version` >= 1),
	`description` text,
	`updated_by` text,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`updated_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);--> statement-breakpoint
CREATE INDEX `app_setting_updated_idx` ON `app_setting` (`updated_at`);--> statement-breakpoint
CREATE INDEX `user_created_idx` ON `user` (`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `billing_order_status_created_idx` ON `billing_order` (`status`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `billing_order_created_idx` ON `billing_order` (`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `billing_subscription_status_event_idx` ON `billing_subscription` (`status`,`event_created`,`id`);--> statement-breakpoint
CREATE INDEX `billing_subscription_user_idx` ON `billing_subscription` (`user_id`,`event_created`);--> statement-breakpoint
CREATE INDEX `billing_subscription_order_idx` ON `billing_subscription` (`order_id`);--> statement-breakpoint
CREATE INDEX `settled_payment_order_idx` ON `settled_payment` (`order_id`);--> statement-breakpoint
CREATE INDEX `settled_payment_created_idx` ON `settled_payment` (`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `credit_ledger_kind_created_idx` ON `credit_ledger` (`kind`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `credit_ledger_created_idx` ON `credit_ledger` (`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `credit_grant_active_exp_idx` ON `credit_grant` (`expires_at`,`remaining_amount`);--> statement-breakpoint
CREATE INDEX `generation_task_created_idx` ON `generation_task` (`created_at`,`status`);
