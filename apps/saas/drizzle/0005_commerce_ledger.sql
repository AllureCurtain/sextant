CREATE TABLE `billing_order` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`request_key` text NOT NULL,
	`product_code` text NOT NULL,
	`product_name` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`currency` text NOT NULL,
	`mode` text NOT NULL,
	`credits` integer NOT NULL,
	`stripe_price_id` text NOT NULL,
	`status` text DEFAULT 'creating' NOT NULL,
	`customer_id` text,
	`checkout_session_id` text,
	`checkout_url` text,
	`subscription_id` text,
	`initial_settlement_key` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `billing_order_checkout_session_id_unique` ON `billing_order` (`checkout_session_id`);--> statement-breakpoint
CREATE INDEX `billing_order_user_idx` ON `billing_order` (`user_id`);--> statement-breakpoint
CREATE TABLE `billing_subscription` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`user_id` text,
	`customer_id` text NOT NULL,
	`status` text NOT NULL,
	`cancel_at_period_end` integer DEFAULT false NOT NULL,
	`event_created` integer NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `billing_order`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE TABLE `credit_ledger` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`amount` integer NOT NULL,
	`kind` text NOT NULL,
	`source_key` text NOT NULL,
	`order_id` text,
	`action` text,
	`balance_after` integer DEFAULT 0 NOT NULL,
	`debt_after` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`order_id`) REFERENCES `billing_order`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `credit_ledger_source_key_unique` ON `credit_ledger` (`source_key`);--> statement-breakpoint
CREATE INDEX `credit_ledger_user_idx` ON `credit_ledger` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `product` (
	`code` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`amount_cents` integer NOT NULL,
	`currency` text NOT NULL,
	`mode` text NOT NULL,
	`credits` integer NOT NULL,
	`stripe_price_id` text,
	`active` integer DEFAULT true NOT NULL
);
--> statement-breakpoint
CREATE TABLE `settled_payment` (
	`id` text PRIMARY KEY NOT NULL,
	`order_id` text NOT NULL,
	`payment_intent_id` text,
	`invoice_id` text,
	`amount_cents` integer NOT NULL,
	`credits` integer NOT NULL,
	`refunded_cents` integer DEFAULT 0 NOT NULL,
	`reversed_credits` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`order_id`) REFERENCES `billing_order`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `settled_payment_payment_intent_id_unique` ON `settled_payment` (`payment_intent_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `settled_payment_invoice_id_unique` ON `settled_payment` (`invoice_id`);--> statement-breakpoint
ALTER TABLE `entitlement` ADD `credit_debt` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX billing_order_user_request_unique ON billing_order(user_id, request_key);
--> statement-breakpoint
INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,balance_after,debt_after,created_at)
SELECT 'opening:' || user_id,user_id,credits,'opening','opening:' || user_id,max(credits,0),max(-credits,0),updated_at FROM entitlement;
--> statement-breakpoint
UPDATE entitlement SET credit_debt=max(-credits,0), credits=max(credits,0);
--> statement-breakpoint
CREATE TRIGGER credit_ledger_validate BEFORE INSERT ON credit_ledger BEGIN
  SELECT CASE WHEN typeof(NEW.amount) != 'integer' OR abs(NEW.amount) > 9007199254740991 THEN RAISE(ABORT, 'invalid credit units') END;
  SELECT CASE WHEN NEW.user_id IS NULL OR NOT EXISTS (SELECT 1 FROM entitlement WHERE user_id=NEW.user_id) THEN RAISE(ABORT, 'missing credit account') END;
  SELECT CASE WHEN NEW.kind='consume' AND (NEW.amount>=0 OR NOT EXISTS (SELECT 1 FROM entitlement WHERE user_id=NEW.user_id AND credits>=-NEW.amount AND credit_debt=0)) THEN RAISE(IGNORE) END;
END;
--> statement-breakpoint
CREATE TRIGGER credit_ledger_apply AFTER INSERT ON credit_ledger BEGIN
  UPDATE entitlement SET
    credits=max(0,credits-credit_debt+NEW.amount),
    credit_debt=max(0,credit_debt-credits-NEW.amount),
    updated_at=NEW.created_at
  WHERE user_id=NEW.user_id;
  UPDATE credit_ledger SET
    balance_after=(SELECT credits FROM entitlement WHERE user_id=NEW.user_id),
    debt_after=(SELECT credit_debt FROM entitlement WHERE user_id=NEW.user_id)
  WHERE id=NEW.id;
  INSERT INTO usage_event (id,user_id,action,credits_used,metadata,created_at)
    SELECT NEW.id,NEW.user_id,coalesce(NEW.action,'paywalled-action'),-NEW.amount,NULL,NEW.created_at
    WHERE NEW.kind='consume';
END;
