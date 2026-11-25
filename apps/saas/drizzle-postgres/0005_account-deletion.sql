ALTER TABLE "user" ADD COLUMN "deletion_started_at" bigint;
--> statement-breakpoint
CREATE FUNCTION sextant_active_owner() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE deletion_started bigint;
BEGIN
  SELECT deletion_started_at INTO deletion_started FROM "user" WHERE id=NEW.user_id FOR UPDATE;
  IF NOT FOUND OR deletion_started IS NOT NULL THEN RAISE EXCEPTION 'account unavailable'; END IF;
  RETURN NEW;
END;
$$;

--> statement-breakpoint
CREATE TRIGGER user_file_active_owner BEFORE INSERT ON user_file FOR EACH ROW EXECUTE FUNCTION sextant_active_owner();

--> statement-breakpoint
CREATE TRIGGER billing_order_active_owner BEFORE INSERT ON billing_order FOR EACH ROW EXECUTE FUNCTION sextant_active_owner();

--> statement-breakpoint
CREATE TRIGGER generation_task_active_owner BEFORE INSERT ON generation_task FOR EACH ROW EXECUTE FUNCTION sextant_active_owner();
