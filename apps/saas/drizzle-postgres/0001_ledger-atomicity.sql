-- Preserve any balances created before ledger enforcement was installed.
INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,balance_after,debt_after,created_at)
SELECT 'opening:' || user_id,user_id,credits-credit_debt,'opening','opening:' || user_id,
  greatest(credits-credit_debt,0),greatest(credit_debt-credits,0),(extract(epoch FROM updated_at)*1000)::bigint
FROM entitlement e WHERE NOT EXISTS (SELECT 1 FROM credit_ledger l WHERE l.user_id=e.user_id);
--> statement-breakpoint
UPDATE entitlement SET credits=greatest(credits-credit_debt,0),credit_debt=greatest(credit_debt-credits,0);
--> statement-breakpoint
-- Each mutation locks its account before checking funds or applying a balance.
-- AFTER INSERT is essential: ON CONFLICT must not apply duplicate ledger effects.
CREATE FUNCTION sextant_validate_credit() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE account_row entitlement%ROWTYPE;
BEGIN
  IF NEW.amount < -9007199254740991 OR NEW.amount > 9007199254740991 THEN
    RAISE EXCEPTION 'invalid credit units';
  END IF;
  SELECT * INTO account_row FROM entitlement WHERE user_id=NEW.user_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'missing credit account'; END IF;
  IF EXISTS (SELECT 1 FROM credit_ledger WHERE id=NEW.id OR source_key=NEW.source_key) THEN
    RETURN NULL;
  END IF;
  IF NEW.kind='consume' AND (NEW.amount>=0 OR account_row.credits < -NEW.amount OR account_row.credit_debt<>0) THEN
    RETURN NULL;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER credit_ledger_validate BEFORE INSERT ON credit_ledger FOR EACH ROW EXECUTE FUNCTION sextant_validate_credit();
--> statement-breakpoint
CREATE FUNCTION sextant_apply_credit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE entitlement SET
    credits=greatest(0,credits-credit_debt+NEW.amount),
    credit_debt=greatest(0,credit_debt-credits-NEW.amount),
    updated_at=to_timestamp(NEW.created_at / 1000.0)
  WHERE user_id=NEW.user_id;
  UPDATE credit_ledger SET
    balance_after=(SELECT credits FROM entitlement WHERE user_id=NEW.user_id),
    debt_after=(SELECT credit_debt FROM entitlement WHERE user_id=NEW.user_id)
  WHERE id=NEW.id;
  IF NEW.kind='consume' THEN
    INSERT INTO usage_event (id,user_id,action,credits_used,metadata,created_at)
      VALUES (NEW.id,NEW.user_id,coalesce(NEW.action,'paywalled-action'),-NEW.amount,NULL,to_timestamp(NEW.created_at / 1000.0));
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER credit_ledger_apply AFTER INSERT ON credit_ledger FOR EACH ROW EXECUTE FUNCTION sextant_apply_credit();
--> statement-breakpoint
ALTER TABLE entitlement ADD CONSTRAINT entitlement_safe_credits CHECK (credits BETWEEN 0 AND 9007199254740991 AND credit_debt BETWEEN 0 AND 9007199254740991);
--> statement-breakpoint
ALTER TABLE product ADD CONSTRAINT product_safe_units CHECK (amount_cents BETWEEN 0 AND 9007199254740991 AND credits BETWEEN 0 AND 9007199254740991);
--> statement-breakpoint
ALTER TABLE billing_order ADD CONSTRAINT order_safe_units CHECK (amount_cents BETWEEN 0 AND 9007199254740991 AND credits BETWEEN 0 AND 9007199254740991);
--> statement-breakpoint
ALTER TABLE settled_payment ADD CONSTRAINT payment_safe_units CHECK (amount_cents BETWEEN 0 AND 9007199254740991 AND credits BETWEEN 0 AND 9007199254740991 AND refunded_cents BETWEEN 0 AND 9007199254740991 AND reversed_credits BETWEEN 0 AND 9007199254740991);

















