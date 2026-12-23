ALTER TABLE `credit_ledger` ADD `payment_id` text;--> statement-breakpoint
ALTER TABLE `credit_ledger` ADD `expires_at` integer;--> statement-breakpoint
CREATE TABLE `credit_grant` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text,
	`source_ledger_id` text,
	`source_kind` text NOT NULL,
	`order_id` text,
	`payment_id` text,
	`initial_amount` integer NOT NULL CHECK (`initial_amount` > 0),
	`remaining_amount` integer NOT NULL CHECK (`remaining_amount` >= 0 AND `remaining_amount` <= `initial_amount`),
	`expired_amount` integer DEFAULT 0 NOT NULL CHECK (`expired_amount` >= 0),
	`expires_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`source_ledger_id`) REFERENCES `credit_ledger`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`order_id`) REFERENCES `billing_order`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`payment_id`) REFERENCES `settled_payment`(`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
CREATE UNIQUE INDEX `credit_grant_source_ledger_id_unique` ON `credit_grant` (`source_ledger_id`);--> statement-breakpoint
CREATE INDEX `credit_grant_fifo_idx` ON `credit_grant` (`user_id`,`expires_at`,`created_at`,`id`);--> statement-breakpoint
CREATE INDEX `credit_grant_payment_idx` ON `credit_grant` (`payment_id`);--> statement-breakpoint
CREATE TABLE `credit_allocation` (
	`id` text PRIMARY KEY NOT NULL,
	`ledger_id` text NOT NULL,
	`grant_id` text NOT NULL,
	`user_id` text,
	`amount` integer NOT NULL,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`ledger_id`) REFERENCES `credit_ledger`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`grant_id`) REFERENCES `credit_grant`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);--> statement-breakpoint
CREATE UNIQUE INDEX `credit_allocation_ledger_grant_unique` ON `credit_allocation` (`ledger_id`,`grant_id`);--> statement-breakpoint
CREATE INDEX `credit_allocation_user_idx` ON `credit_allocation` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `credit_allocation_grant_idx` ON `credit_allocation` (`grant_id`);--> statement-breakpoint
CREATE TABLE `credit_redemption_code` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`code_hash` text NOT NULL,
	`credits` integer NOT NULL CHECK (`credits` > 0),
	`max_total_claims` integer NOT NULL CHECK (`max_total_claims` >= 1),
	`max_per_user` integer NOT NULL CHECK (`max_per_user` >= 1),
	`claimed_count` integer DEFAULT 0 NOT NULL CHECK (`claimed_count` >= 0 AND `claimed_count` <= `max_total_claims`),
	`lot_ttl_days` integer,
	`expires_at` integer,
	`revoked_at` integer,
	`created_by` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`created_by`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);--> statement-breakpoint
CREATE UNIQUE INDEX `credit_redemption_code_code_hash_unique` ON `credit_redemption_code` (`code_hash`);--> statement-breakpoint
CREATE INDEX `credit_redemption_code_created_idx` ON `credit_redemption_code` (`created_at`,`id`);--> statement-breakpoint
CREATE TABLE `credit_redemption` (
	`id` text PRIMARY KEY NOT NULL,
	`code_id` text NOT NULL,
	`user_id` text,
	`request_key` text NOT NULL,
	`ledger_id` text NOT NULL,
	`grant_id` text NOT NULL,
	`credits` integer NOT NULL CHECK (`credits` > 0),
	`lot_expires_at` integer,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`code_id`) REFERENCES `credit_redemption_code`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`ledger_id`) REFERENCES `credit_ledger`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`grant_id`) REFERENCES `credit_grant`(`id`) ON UPDATE no action ON DELETE no action
);--> statement-breakpoint
CREATE UNIQUE INDEX `credit_redemption_ledger_id_unique` ON `credit_redemption` (`ledger_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `credit_redemption_grant_id_unique` ON `credit_redemption` (`grant_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `credit_redemption_user_request_unique` ON `credit_redemption` (`user_id`,`request_key`);--> statement-breakpoint
CREATE INDEX `credit_redemption_code_user_idx` ON `credit_redemption` (`code_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `credit_redemption_user_created_idx` ON `credit_redemption` (`user_id`,`created_at`);--> statement-breakpoint
-- Historical backfill: materialize one perpetual lot per existing positive balance.
INSERT INTO `credit_grant` (
	`id`,
	`user_id`,
	`source_ledger_id`,
	`source_kind`,
	`order_id`,
	`payment_id`,
	`initial_amount`,
	`remaining_amount`,
	`expired_amount`,
	`expires_at`,
	`created_at`
)
SELECT
	'legacy:' || `user_id`,
	`user_id`,
	NULL,
	'opening',
	NULL,
	NULL,
	`credits`,
	`credits`,
	0,
	NULL,
	`updated_at`
FROM `entitlement`
WHERE `credits` > 0
ON CONFLICT(`id`) DO NOTHING;--> statement-breakpoint
DROP TRIGGER IF EXISTS `credit_ledger_validate`;--> statement-breakpoint
DROP TRIGGER IF EXISTS `credit_ledger_apply`;--> statement-breakpoint
DROP TRIGGER IF EXISTS `generation_task_validate`;--> statement-breakpoint
CREATE TRIGGER `credit_ledger_validate` BEFORE INSERT ON `credit_ledger` BEGIN
  SELECT CASE WHEN typeof(NEW.amount) != 'integer' OR abs(NEW.amount) > 9007199254740991 THEN RAISE(ABORT, 'invalid credit units') END;
  SELECT CASE WHEN NEW.user_id IS NULL OR NOT EXISTS (SELECT 1 FROM entitlement WHERE user_id = NEW.user_id) THEN RAISE(ABORT, 'missing credit account') END;
  SELECT CASE WHEN NEW.kind = 'consume' AND (
    NEW.amount >= 0
    OR NOT EXISTS (
      SELECT 1 FROM entitlement
      WHERE user_id = NEW.user_id
        AND credit_debt = 0
        AND COALESCE((
          SELECT SUM(remaining_amount)
          FROM credit_grant
          WHERE user_id = NEW.user_id
            AND remaining_amount > 0
            AND (expires_at IS NULL OR expires_at > NEW.created_at)
        ), 0) >= -NEW.amount
    )
  ) THEN RAISE(IGNORE) END;
  SELECT CASE WHEN NEW.kind = 'reserve' AND (
    NEW.amount >= 0
    OR NOT EXISTS (
      SELECT 1 FROM entitlement
      WHERE user_id = NEW.user_id
        AND credit_debt = 0
        AND COALESCE((
          SELECT SUM(remaining_amount)
          FROM credit_grant
          WHERE user_id = NEW.user_id
            AND remaining_amount > 0
            AND (expires_at IS NULL OR expires_at > NEW.created_at)
        ), 0) >= -NEW.amount
    )
  ) THEN RAISE(ABORT, 'insufficient generation credits') END;
END;--> statement-breakpoint
CREATE TRIGGER `generation_task_validate` BEFORE INSERT ON `generation_task` BEGIN
  SELECT CASE WHEN NEW.status <> 'queued' OR NEW.cost <> 1 OR NEW.attempts <> 0 OR NEW.lease IS NOT NULL OR NEW.result IS NOT NULL THEN RAISE(ABORT, 'invalid generation reservation') END;
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1 FROM entitlement
    WHERE user_id = NEW.user_id
      AND credit_debt = 0
      AND COALESCE((
        SELECT SUM(remaining_amount)
        FROM credit_grant
        WHERE user_id = NEW.user_id
          AND remaining_amount > 0
          AND (expires_at IS NULL OR expires_at > NEW.created_at)
      ), 0) >= NEW.cost
  ) THEN RAISE(ABORT, 'insufficient generation credits') END;
END;--> statement-breakpoint
CREATE TRIGGER `credit_ledger_apply` AFTER INSERT ON `credit_ledger` BEGIN
  -- (a) Materialize expired lots for this account as of NEW.created_at.
  -- When an explicit 'expire' ledger row is inserted, capture exact per-lot allocations first.
  INSERT INTO credit_allocation (id, ledger_id, grant_id, user_id, amount, created_at)
  SELECT NEW.id || ':' || id, NEW.id, id, NEW.user_id, -remaining_amount, NEW.created_at
  FROM credit_grant
  WHERE NEW.kind = 'expire'
    AND user_id = NEW.user_id
    AND remaining_amount > 0
    AND expires_at IS NOT NULL
    AND expires_at <= NEW.created_at;

  UPDATE credit_grant
  SET expired_amount = expired_amount + remaining_amount,
      remaining_amount = 0
  WHERE user_id = NEW.user_id
    AND remaining_amount > 0
    AND expires_at IS NOT NULL
    AND expires_at <= NEW.created_at;

  -- (b) Grant / opening / redemption: create lot and absorb existing credit_debt.
  INSERT INTO credit_grant (
    id, user_id, source_ledger_id, source_kind, order_id, payment_id,
    initial_amount, remaining_amount, expired_amount, expires_at, created_at
  )
  SELECT
    'lot:' || NEW.id,
    NEW.user_id,
    NEW.id,
    NEW.kind,
    NEW.order_id,
    COALESCE(
      NEW.payment_id,
      CASE
        WHEN NEW.source_key LIKE 'grant:%'
          AND EXISTS (SELECT 1 FROM settled_payment WHERE id = substr(NEW.source_key, 7))
        THEN substr(NEW.source_key, 7)
        ELSE NULL
      END
    ),
    NEW.amount,
    max(0, NEW.amount - (SELECT credit_debt FROM entitlement WHERE user_id = NEW.user_id)),
    0,
    NEW.expires_at,
    NEW.created_at
  WHERE NEW.amount > 0 AND NEW.kind <> 'release';

  UPDATE entitlement
  SET credit_debt = max(0, credit_debt - NEW.amount)
  WHERE user_id = NEW.user_id AND NEW.amount > 0 AND NEW.kind <> 'release';

  -- (c) Release of reserved AI task credits: never resurrect expired lots; pay down debt first.
  UPDATE credit_grant
  SET expired_amount = expired_amount + COALESCE((
    SELECT -a.amount
    FROM credit_allocation a
    WHERE a.ledger_id = 'reserve:' || substr(NEW.id, 8)
      AND a.grant_id = credit_grant.id
  ), 0)
  WHERE NEW.amount > 0
    AND NEW.kind = 'release'
    AND expires_at IS NOT NULL
    AND expires_at <= NEW.created_at
    AND id IN (
      SELECT grant_id FROM credit_allocation WHERE ledger_id = 'reserve:' || substr(NEW.id, 8)
    );

  INSERT INTO credit_allocation (id, ledger_id, grant_id, user_id, amount, created_at)
  SELECT
    NEW.id || ':' || grant_id,
    NEW.id,
    grant_id,
    NEW.user_id,
    restored,
    NEW.created_at
  FROM (
    SELECT
      grant_id,
      max(0, min(reserved, cum - debt_pay)) AS restored
    FROM (
      SELECT
        a.grant_id AS grant_id,
        -a.amount AS reserved,
        SUM(-a.amount) OVER (
          ORDER BY
            CASE WHEN g.expires_at IS NULL THEN 1 ELSE 0 END ASC,
            g.expires_at ASC,
            g.created_at ASC,
            g.id ASC
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS cum,
        min(
          (SELECT credit_debt FROM entitlement WHERE user_id = NEW.user_id),
          COALESCE((
            SELECT SUM(-a2.amount)
            FROM credit_allocation a2
            JOIN credit_grant g2 ON g2.id = a2.grant_id
            WHERE a2.ledger_id = 'reserve:' || substr(NEW.id, 8)
              AND (g2.expires_at IS NULL OR g2.expires_at > NEW.created_at)
          ), 0)
        ) AS debt_pay
      FROM credit_allocation a
      JOIN credit_grant g ON g.id = a.grant_id
      WHERE NEW.amount > 0
        AND NEW.kind = 'release'
        AND a.ledger_id = 'reserve:' || substr(NEW.id, 8)
        AND (g.expires_at IS NULL OR g.expires_at > NEW.created_at)
    )
  )
  WHERE restored > 0;

  UPDATE credit_grant
  SET remaining_amount = remaining_amount + (
    SELECT a.amount FROM credit_allocation a
    WHERE a.ledger_id = NEW.id AND a.grant_id = credit_grant.id
  )
  WHERE NEW.amount > 0
    AND NEW.kind = 'release'
    AND id IN (SELECT grant_id FROM credit_allocation WHERE ledger_id = NEW.id);

  UPDATE entitlement
  SET credit_debt = max(
    0,
    credit_debt - COALESCE((
      SELECT SUM(-a.amount)
      FROM credit_allocation a
      JOIN credit_grant g ON g.id = a.grant_id
      WHERE a.ledger_id = 'reserve:' || substr(NEW.id, 8)
        AND (g.expires_at IS NULL OR g.expires_at > NEW.created_at)
    ), 0)
  )
  WHERE user_id = NEW.user_id AND NEW.amount > 0 AND NEW.kind = 'release';

  -- (d) Consume / reserve: atomic FIFO debit across active lots.
  INSERT INTO credit_allocation (id, ledger_id, grant_id, user_id, amount, created_at)
  SELECT
    NEW.id || ':' || grant_id,
    NEW.id,
    grant_id,
    NEW.user_id,
    -take,
    NEW.created_at
  FROM (
    SELECT
      id AS grant_id,
      min(remaining_amount, (-NEW.amount) - (cum - remaining_amount)) AS take
    FROM (
      SELECT
        id,
        remaining_amount,
        SUM(remaining_amount) OVER (
          ORDER BY
            CASE WHEN expires_at IS NULL THEN 1 ELSE 0 END ASC,
            expires_at ASC,
            created_at ASC,
            id ASC
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS cum
      FROM credit_grant
      WHERE NEW.amount < 0
        AND NEW.kind IN ('consume', 'reserve')
        AND user_id = NEW.user_id
        AND remaining_amount > 0
        AND (expires_at IS NULL OR expires_at > NEW.created_at)
    )
    WHERE cum - remaining_amount < -NEW.amount
  )
  WHERE take > 0;

  UPDATE credit_grant
  SET remaining_amount = remaining_amount + (
    SELECT a.amount FROM credit_allocation a
    WHERE a.ledger_id = NEW.id AND a.grant_id = credit_grant.id
  )
  WHERE NEW.amount < 0
    AND NEW.kind IN ('consume', 'reserve')
    AND id IN (SELECT grant_id FROM credit_allocation WHERE ledger_id = NEW.id);

  -- (e) Refund and other non-consume negative adjustments: claw back matching payment lot first, then FIFO active lots, shortfall to debt.
  INSERT INTO credit_allocation (id, ledger_id, grant_id, user_id, amount, created_at)
  SELECT
    NEW.id || ':' || grant_id,
    NEW.id,
    grant_id,
    NEW.user_id,
    -take,
    NEW.created_at
  FROM (
    SELECT
      id AS grant_id,
      min(remaining_amount, (-NEW.amount) - (cum - remaining_amount)) AS take
    FROM (
      SELECT
        id,
        remaining_amount,
        SUM(remaining_amount) OVER (
          ORDER BY
            CASE
              WHEN payment_id IS NOT NULL
                AND (
                  NEW.payment_id = payment_id
                  OR substr(NEW.source_key, 1, length('refund:' || payment_id || ':')) = 'refund:' || payment_id || ':'
                )
              THEN 0 ELSE 1
            END ASC,
            CASE WHEN expires_at IS NULL THEN 1 ELSE 0 END ASC,
            expires_at ASC,
            created_at ASC,
            id ASC
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS cum
      FROM credit_grant
      WHERE NEW.amount < 0
        AND NEW.kind NOT IN ('consume', 'reserve', 'expire')
        AND user_id = NEW.user_id
        AND remaining_amount > 0
        AND (expires_at IS NULL OR expires_at > NEW.created_at)
    )
    WHERE cum - remaining_amount < -NEW.amount
  )
  WHERE take > 0;

  UPDATE credit_grant
  SET remaining_amount = remaining_amount + (
    SELECT a.amount FROM credit_allocation a
    WHERE a.ledger_id = NEW.id AND a.grant_id = credit_grant.id
  )
  WHERE NEW.amount < 0
    AND NEW.kind NOT IN ('consume', 'reserve', 'expire')
    AND id IN (SELECT grant_id FROM credit_allocation WHERE ledger_id = NEW.id);

  UPDATE entitlement
  SET credit_debt = credit_debt + ((-NEW.amount) - COALESCE((
    SELECT SUM(-amount) FROM credit_allocation WHERE ledger_id = NEW.id
  ), 0))
  WHERE user_id = NEW.user_id AND NEW.amount < 0 AND NEW.kind NOT IN ('consume', 'reserve', 'expire');

  -- (f) Recompute active spendable balance, snapshot ledger, and log consume usage_event.
  UPDATE entitlement
  SET credits = COALESCE((
        SELECT SUM(remaining_amount)
        FROM credit_grant
        WHERE user_id = NEW.user_id
          AND remaining_amount > 0
          AND (expires_at IS NULL OR expires_at > NEW.created_at)
      ), 0),
      updated_at = NEW.created_at
  WHERE user_id = NEW.user_id;

  UPDATE credit_ledger
  SET balance_after = (SELECT credits FROM entitlement WHERE user_id = NEW.user_id),
      debt_after = (SELECT credit_debt FROM entitlement WHERE user_id = NEW.user_id)
  WHERE id = NEW.id;

  INSERT INTO usage_event (id, user_id, action, credits_used, metadata, created_at)
  SELECT NEW.id, NEW.user_id, coalesce(NEW.action, 'paywalled-action'), -NEW.amount, NULL, NEW.created_at
  WHERE NEW.kind = 'consume';
END;--> statement-breakpoint
CREATE TRIGGER `credit_redemption_validate` BEFORE INSERT ON `credit_redemption` BEGIN
  SELECT CASE WHEN NOT EXISTS (
    SELECT 1
    FROM credit_redemption_code c
    WHERE c.id = NEW.code_id
      AND NEW.user_id IS NOT NULL
      AND NEW.credits = c.credits
      AND c.revoked_at IS NULL
      AND (c.expires_at IS NULL OR c.expires_at > NEW.created_at)
      AND c.claimed_count < c.max_total_claims
      AND (
        SELECT COUNT(*)
        FROM credit_redemption r
        WHERE r.code_id = NEW.code_id AND r.user_id = NEW.user_id
      ) < c.max_per_user
  ) THEN RAISE(ABORT, 'redemption unavailable') END;
END;--> statement-breakpoint
CREATE TRIGGER `credit_redemption_apply` AFTER INSERT ON `credit_redemption` BEGIN
  UPDATE credit_redemption_code
  SET claimed_count = claimed_count + 1
  WHERE id = NEW.code_id;
END;
