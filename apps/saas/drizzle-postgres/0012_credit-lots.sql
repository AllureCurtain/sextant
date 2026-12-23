ALTER TABLE "credit_ledger" ADD COLUMN "payment_id" text;--> statement-breakpoint
ALTER TABLE "credit_ledger" ADD COLUMN "expires_at" bigint;--> statement-breakpoint
CREATE TABLE "credit_grant" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text,
	"source_ledger_id" text,
	"source_kind" text NOT NULL,
	"order_id" text,
	"payment_id" text,
	"initial_amount" bigint NOT NULL,
	"remaining_amount" bigint NOT NULL,
	"expired_amount" bigint DEFAULT 0 NOT NULL,
	"expires_at" bigint,
	"created_at" bigint NOT NULL,
	CONSTRAINT "credit_grant_source_ledger_id_unique" UNIQUE("source_ledger_id"),
	CONSTRAINT "credit_grant_amounts_valid" CHECK ("initial_amount" > 0 AND "remaining_amount" >= 0 AND "expired_amount" >= 0 AND "remaining_amount" <= "initial_amount")
);--> statement-breakpoint
ALTER TABLE "credit_grant" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "credit_grant" ADD CONSTRAINT "credit_grant_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_grant" ADD CONSTRAINT "credit_grant_source_ledger_id_credit_ledger_id_fk" FOREIGN KEY ("source_ledger_id") REFERENCES "public"."credit_ledger"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_grant" ADD CONSTRAINT "credit_grant_order_id_billing_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."billing_order"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_grant" ADD CONSTRAINT "credit_grant_payment_id_settled_payment_id_fk" FOREIGN KEY ("payment_id") REFERENCES "public"."settled_payment"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "credit_grant_fifo_idx" ON "credit_grant" USING btree ("user_id","expires_at","created_at","id");--> statement-breakpoint
CREATE INDEX "credit_grant_payment_idx" ON "credit_grant" USING btree ("payment_id");--> statement-breakpoint
CREATE TABLE "credit_allocation" (
	"id" text PRIMARY KEY NOT NULL,
	"ledger_id" text NOT NULL,
	"grant_id" text NOT NULL,
	"user_id" text,
	"amount" bigint NOT NULL,
	"created_at" bigint NOT NULL
);--> statement-breakpoint
ALTER TABLE "credit_allocation" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "credit_allocation" ADD CONSTRAINT "credit_allocation_ledger_id_credit_ledger_id_fk" FOREIGN KEY ("ledger_id") REFERENCES "public"."credit_ledger"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_allocation" ADD CONSTRAINT "credit_allocation_grant_id_credit_grant_id_fk" FOREIGN KEY ("grant_id") REFERENCES "public"."credit_grant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_allocation" ADD CONSTRAINT "credit_allocation_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "credit_allocation_ledger_grant_unique" ON "credit_allocation" USING btree ("ledger_id","grant_id");--> statement-breakpoint
CREATE INDEX "credit_allocation_user_idx" ON "credit_allocation" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "credit_allocation_grant_idx" ON "credit_allocation" USING btree ("grant_id");--> statement-breakpoint
CREATE TABLE "credit_redemption_code" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"code_hash" text NOT NULL,
	"credits" bigint NOT NULL,
	"max_total_claims" bigint NOT NULL,
	"max_per_user" bigint NOT NULL,
	"claimed_count" bigint DEFAULT 0 NOT NULL,
	"lot_ttl_days" bigint,
	"expires_at" bigint,
	"revoked_at" bigint,
	"created_by" text,
	"created_at" bigint NOT NULL,
	CONSTRAINT "credit_redemption_code_code_hash_unique" UNIQUE("code_hash"),
	CONSTRAINT "credit_redemption_code_valid" CHECK ("credits" > 0 AND "max_total_claims" >= 1 AND "max_per_user" >= 1 AND "claimed_count" >= 0 AND "claimed_count" <= "max_total_claims")
);--> statement-breakpoint
ALTER TABLE "credit_redemption_code" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "credit_redemption_code" ADD CONSTRAINT "credit_redemption_code_created_by_user_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "credit_redemption_code_created_idx" ON "credit_redemption_code" USING btree ("created_at","id");--> statement-breakpoint
CREATE TABLE "credit_redemption" (
	"id" text PRIMARY KEY NOT NULL,
	"code_id" text NOT NULL,
	"user_id" text,
	"request_key" text NOT NULL,
	"ledger_id" text NOT NULL,
	"grant_id" text NOT NULL,
	"credits" bigint NOT NULL,
	"lot_expires_at" bigint,
	"created_at" bigint NOT NULL,
	CONSTRAINT "credit_redemption_ledger_id_unique" UNIQUE("ledger_id"),
	CONSTRAINT "credit_redemption_grant_id_unique" UNIQUE("grant_id"),
	CONSTRAINT "credit_redemption_credits_positive" CHECK ("credits" > 0)
);--> statement-breakpoint
ALTER TABLE "credit_redemption" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "credit_redemption" ADD CONSTRAINT "credit_redemption_code_id_credit_redemption_code_id_fk" FOREIGN KEY ("code_id") REFERENCES "public"."credit_redemption_code"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_redemption" ADD CONSTRAINT "credit_redemption_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_redemption" ADD CONSTRAINT "credit_redemption_ledger_id_credit_ledger_id_fk" FOREIGN KEY ("ledger_id") REFERENCES "public"."credit_ledger"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "credit_redemption" ADD CONSTRAINT "credit_redemption_grant_id_credit_grant_id_fk" FOREIGN KEY ("grant_id") REFERENCES "public"."credit_grant"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "credit_redemption_user_request_unique" ON "credit_redemption" USING btree ("user_id","request_key");--> statement-breakpoint
CREATE INDEX "credit_redemption_code_user_idx" ON "credit_redemption" USING btree ("code_id","user_id");--> statement-breakpoint
CREATE INDEX "credit_redemption_user_created_idx" ON "credit_redemption" USING btree ("user_id","created_at");--> statement-breakpoint
-- Historical backfill: materialize one perpetual lot per existing positive balance.
INSERT INTO "credit_grant" (
	"id",
	"user_id",
	"source_ledger_id",
	"source_kind",
	"order_id",
	"payment_id",
	"initial_amount",
	"remaining_amount",
	"expired_amount",
	"expires_at",
	"created_at"
)
SELECT
	'legacy:' || "user_id",
	"user_id",
	NULL,
	'opening',
	NULL,
	NULL,
	"credits",
	"credits",
	0,
	NULL,
	(extract(epoch FROM "updated_at") * 1000)::bigint
FROM "entitlement"
WHERE "credits" > 0
ON CONFLICT ("id") DO NOTHING;--> statement-breakpoint
CREATE OR REPLACE FUNCTION sextant_validate_credit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  account_row entitlement%ROWTYPE;
  active_spendable bigint;
BEGIN
  IF NEW.amount < -9007199254740991 OR NEW.amount > 9007199254740991 THEN
    RAISE EXCEPTION 'invalid credit units';
  END IF;
  SELECT * INTO account_row FROM entitlement WHERE user_id = NEW.user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'missing credit account'; END IF;
  IF EXISTS (SELECT 1 FROM credit_ledger WHERE id = NEW.id OR source_key = NEW.source_key) THEN
    RETURN NULL;
  END IF;
  IF NEW.kind = 'consume' THEN
    SELECT COALESCE(SUM(remaining_amount), 0) INTO active_spendable
    FROM credit_grant
    WHERE user_id = NEW.user_id
      AND remaining_amount > 0
      AND (expires_at IS NULL OR expires_at > NEW.created_at);
    IF NEW.amount >= 0 OR account_row.credit_debt <> 0 OR active_spendable < -NEW.amount THEN
      RETURN NULL;
    END IF;
  ELSIF NEW.kind = 'reserve' THEN
    SELECT COALESCE(SUM(remaining_amount), 0) INTO active_spendable
    FROM credit_grant
    WHERE user_id = NEW.user_id
      AND remaining_amount > 0
      AND (expires_at IS NULL OR expires_at > NEW.created_at);
    IF NEW.amount >= 0 OR account_row.credit_debt <> 0 OR active_spendable < -NEW.amount THEN
      RAISE EXCEPTION 'insufficient generation credits';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION sextant_generation_validate() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  account_row entitlement%ROWTYPE;
  active_spendable bigint;
BEGIN
  IF TG_OP = 'INSERT' THEN
    SELECT * INTO account_row FROM entitlement WHERE user_id = NEW.user_id FOR UPDATE;
    IF NOT FOUND OR account_row.credit_debt <> 0 THEN
      RAISE EXCEPTION 'insufficient generation credits';
    END IF;
    SELECT COALESCE(SUM(remaining_amount), 0) INTO active_spendable
    FROM credit_grant
    WHERE user_id = NEW.user_id
      AND remaining_amount > 0
      AND (expires_at IS NULL OR expires_at > NEW.created_at);
    IF active_spendable < NEW.cost THEN
      RAISE EXCEPTION 'insufficient generation credits';
    END IF;
    IF NEW.status <> 'queued' OR NEW.attempts <> 0 OR NEW.lease IS NOT NULL OR NEW.result IS NOT NULL THEN
      RAISE EXCEPTION 'invalid generation reservation';
    END IF;
  ELSE
    IF NEW.id <> OLD.id OR NEW.kind <> OLD.kind OR NEW.model <> OLD.model OR NEW.created_at <> OLD.created_at OR NEW.expires_at <> OLD.expires_at OR NEW.user_id <> OLD.user_id OR NEW.cost <> OLD.cost OR NEW.input_hash <> OLD.input_hash OR NEW.request_key <> OLD.request_key THEN
      RAISE EXCEPTION 'immutable generation identity';
    END IF;
    IF NOT ((OLD.status = 'queued' AND NEW.status IN ('running', 'failed')) OR (OLD.status = 'running' AND NEW.status IN ('succeeded', 'failed'))) THEN
      RAISE EXCEPTION 'invalid generation transition';
    END IF;
    IF NEW.status = 'succeeded' AND (NEW.result IS NULL OR length(NEW.result) = 0) THEN
      RAISE EXCEPTION 'missing generation result';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION sextant_apply_credit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  old_debt bigint;
  resolved_payment_id text;
  reserve_ledger_id text;
  unexpired_total bigint;
  debt_pay bigint;
  clawed bigint;
  active_spendable bigint;
  final_debt bigint;
BEGIN
  -- (a) Materialize expired lots for this account as of NEW.created_at.
  IF NEW.kind = 'expire' THEN
    INSERT INTO credit_allocation (id, ledger_id, grant_id, user_id, amount, created_at)
    SELECT NEW.id || ':' || id, NEW.id, id, NEW.user_id, -remaining_amount, NEW.created_at
    FROM credit_grant
    WHERE user_id = NEW.user_id
      AND remaining_amount > 0
      AND expires_at IS NOT NULL
      AND expires_at <= NEW.created_at;
  END IF;

  UPDATE credit_grant
  SET expired_amount = expired_amount + remaining_amount,
      remaining_amount = 0
  WHERE user_id = NEW.user_id
    AND remaining_amount > 0
    AND expires_at IS NOT NULL
    AND expires_at <= NEW.created_at;

  SELECT credit_debt INTO old_debt FROM entitlement WHERE user_id = NEW.user_id;

  -- (b) Grant / opening / redemption: create lot and absorb existing credit_debt.
  IF NEW.amount > 0 AND NEW.kind <> 'release' THEN
    resolved_payment_id := NEW.payment_id;
    IF resolved_payment_id IS NULL AND NEW.source_key LIKE 'grant:%' THEN
      SELECT id INTO resolved_payment_id
      FROM settled_payment
      WHERE id = substr(NEW.source_key, 7);
    END IF;

    INSERT INTO credit_grant (
      id, user_id, source_ledger_id, source_kind, order_id, payment_id,
      initial_amount, remaining_amount, expired_amount, expires_at, created_at
    ) VALUES (
      'lot:' || NEW.id,
      NEW.user_id,
      NEW.id,
      NEW.kind,
      NEW.order_id,
      resolved_payment_id,
      NEW.amount,
      GREATEST(0, NEW.amount - old_debt),
      0,
      NEW.expires_at,
      NEW.created_at
    );

    UPDATE entitlement
    SET credit_debt = GREATEST(0, old_debt - NEW.amount)
    WHERE user_id = NEW.user_id;

  -- (c) Release of reserved AI task credits: never resurrect expired lots; pay down debt first.
  ELSIF NEW.amount > 0 AND NEW.kind = 'release' THEN
    reserve_ledger_id := 'reserve:' || substr(NEW.id, 8);

    UPDATE credit_grant g
    SET expired_amount = g.expired_amount + (-a.amount)
    FROM credit_allocation a
    WHERE a.ledger_id = reserve_ledger_id
      AND a.grant_id = g.id
      AND g.expires_at IS NOT NULL
      AND g.expires_at <= NEW.created_at;

    SELECT COALESCE(SUM(-a.amount), 0) INTO unexpired_total
    FROM credit_allocation a
    JOIN credit_grant g ON g.id = a.grant_id
    WHERE a.ledger_id = reserve_ledger_id
      AND (g.expires_at IS NULL OR g.expires_at > NEW.created_at);

    debt_pay := LEAST(old_debt, unexpired_total);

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
        GREATEST(0, LEAST(reserved, cum - debt_pay)) AS restored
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
          ) AS cum
        FROM credit_allocation a
        JOIN credit_grant g ON g.id = a.grant_id
        WHERE a.ledger_id = reserve_ledger_id
          AND (g.expires_at IS NULL OR g.expires_at > NEW.created_at)
      ) ordered_release
    ) computed_release
    WHERE restored > 0;

    UPDATE credit_grant g
    SET remaining_amount = g.remaining_amount + a.amount
    FROM credit_allocation a
    WHERE a.ledger_id = NEW.id AND a.grant_id = g.id;

    UPDATE entitlement
    SET credit_debt = GREATEST(0, old_debt - unexpired_total)
    WHERE user_id = NEW.user_id;

  -- (d) Consume / reserve: atomic FIFO debit across active lots.
  ELSIF NEW.amount < 0 AND NEW.kind IN ('consume', 'reserve') THEN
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
        LEAST(remaining_amount, (-NEW.amount) - (cum - remaining_amount)) AS take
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
        WHERE user_id = NEW.user_id
          AND remaining_amount > 0
          AND (expires_at IS NULL OR expires_at > NEW.created_at)
      ) ordered_lots
      WHERE cum - remaining_amount < -NEW.amount
    ) debit_lots
    WHERE take > 0;

    UPDATE credit_grant g
    SET remaining_amount = g.remaining_amount + a.amount
    FROM credit_allocation a
    WHERE a.ledger_id = NEW.id AND a.grant_id = g.id;

  -- (e) Refund and other non-consume negative adjustments: claw back matching payment lot first, then FIFO active lots, shortfall to debt.
  ELSIF NEW.amount < 0 AND NEW.kind NOT IN ('consume', 'reserve', 'expire') THEN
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
        LEAST(remaining_amount, (-NEW.amount) - (cum - remaining_amount)) AS take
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
        WHERE user_id = NEW.user_id
          AND remaining_amount > 0
          AND (expires_at IS NULL OR expires_at > NEW.created_at)
      ) ordered_refund_lots
      WHERE cum - remaining_amount < -NEW.amount
    ) refund_lots
    WHERE take > 0;

    UPDATE credit_grant g
    SET remaining_amount = g.remaining_amount + a.amount
    FROM credit_allocation a
    WHERE a.ledger_id = NEW.id AND a.grant_id = g.id;

    SELECT COALESCE(SUM(-amount), 0) INTO clawed
    FROM credit_allocation
    WHERE ledger_id = NEW.id;

    UPDATE entitlement
    SET credit_debt = old_debt + ((-NEW.amount) - clawed)
    WHERE user_id = NEW.user_id;
  END IF;

  -- (f) Recompute active spendable balance, snapshot ledger, and log consume usage_event.
  SELECT COALESCE(SUM(remaining_amount), 0) INTO active_spendable
  FROM credit_grant
  WHERE user_id = NEW.user_id
    AND remaining_amount > 0
    AND (expires_at IS NULL OR expires_at > NEW.created_at);

  UPDATE entitlement
  SET credits = active_spendable,
      updated_at = to_timestamp(NEW.created_at / 1000.0)
  WHERE user_id = NEW.user_id
  RETURNING credit_debt INTO final_debt;

  UPDATE credit_ledger
  SET balance_after = active_spendable,
      debt_after = final_debt
  WHERE id = NEW.id;

  IF NEW.kind = 'consume' THEN
    INSERT INTO usage_event (id, user_id, action, credits_used, metadata, created_at)
    VALUES (
      NEW.id,
      NEW.user_id,
      coalesce(NEW.action, 'paywalled-action'),
      -NEW.amount,
      NULL,
      to_timestamp(NEW.created_at / 1000.0)
    );
  END IF;

  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION sextant_validate_redemption() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  code_row credit_redemption_code%ROWTYPE;
  user_claims bigint;
BEGIN
  SELECT * INTO code_row FROM credit_redemption_code WHERE id = NEW.code_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'redemption unavailable';
  END IF;
  IF NEW.user_id IS NULL
     OR NEW.credits <> code_row.credits
     OR code_row.revoked_at IS NOT NULL
     OR (code_row.expires_at IS NOT NULL AND code_row.expires_at <= NEW.created_at)
     OR code_row.claimed_count >= code_row.max_total_claims THEN
    RAISE EXCEPTION 'redemption unavailable';
  END IF;
  SELECT COUNT(*) INTO user_claims
  FROM credit_redemption
  WHERE code_id = NEW.code_id AND user_id = NEW.user_id;
  IF user_claims >= code_row.max_per_user THEN
    RAISE EXCEPTION 'redemption unavailable';
  END IF;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER credit_redemption_validate BEFORE INSERT ON credit_redemption FOR EACH ROW EXECUTE FUNCTION sextant_validate_redemption();--> statement-breakpoint
CREATE OR REPLACE FUNCTION sextant_apply_redemption() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE credit_redemption_code
  SET claimed_count = claimed_count + 1
  WHERE id = NEW.code_id;
  RETURN NEW;
END;
$$;--> statement-breakpoint
CREATE TRIGGER credit_redemption_apply AFTER INSERT ON credit_redemption FOR EACH ROW EXECUTE FUNCTION sextant_apply_redemption();
