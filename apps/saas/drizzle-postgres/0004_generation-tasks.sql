CREATE TABLE "generation_task" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"request_key" text NOT NULL,
	"input_hash" text NOT NULL,
	"kind" text NOT NULL,
	"model" text NOT NULL,
	"input" text NOT NULL,
	"status" text NOT NULL,
	"result" text,
	"error" text,
	"lease" text,
	"cost" bigint NOT NULL,
	"attempts" bigint NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"expires_at" bigint NOT NULL,
	"lease_until" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "generation_task" ADD CONSTRAINT "generation_task_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "generation_task_user_request" ON "generation_task" USING btree ("user_id","request_key");--> statement-breakpoint
CREATE INDEX "generation_task_pending" ON "generation_task" USING btree ("status","created_at");
--> statement-breakpoint
ALTER TABLE generation_task ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE generation_task ADD CONSTRAINT generation_task_valid CHECK (cost=1 AND attempts BETWEEN 0 AND 1 AND status IN ('queued','running','succeeded','failed'));
--> statement-breakpoint
CREATE FUNCTION sextant_generation_validate() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE account_row entitlement%ROWTYPE;
BEGIN
  IF TG_OP='INSERT' THEN
    SELECT * INTO account_row FROM entitlement WHERE user_id=NEW.user_id FOR UPDATE;
    IF NOT FOUND OR account_row.credits<NEW.cost OR account_row.credit_debt<>0 THEN RAISE EXCEPTION 'insufficient generation credits'; END IF;
    IF NEW.status<>'queued' OR NEW.attempts<>0 OR NEW.lease IS NOT NULL OR NEW.result IS NOT NULL THEN RAISE EXCEPTION 'invalid generation reservation'; END IF;
  ELSE
    IF NEW.id<>OLD.id OR NEW.kind<>OLD.kind OR NEW.model<>OLD.model OR NEW.created_at<>OLD.created_at OR NEW.expires_at<>OLD.expires_at OR NEW.user_id<>OLD.user_id OR NEW.cost<>OLD.cost OR NEW.input_hash<>OLD.input_hash OR NEW.request_key<>OLD.request_key THEN RAISE EXCEPTION 'immutable generation identity'; END IF;
    IF NOT ((OLD.status='queued' AND NEW.status IN ('running','failed')) OR (OLD.status='running' AND NEW.status IN ('succeeded','failed'))) THEN RAISE EXCEPTION 'invalid generation transition'; END IF;
    IF NEW.status='succeeded' AND (NEW.result IS NULL OR length(NEW.result)=0) THEN RAISE EXCEPTION 'missing generation result'; END IF;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER generation_task_validate BEFORE INSERT OR UPDATE ON generation_task FOR EACH ROW EXECUTE FUNCTION sextant_generation_validate();
--> statement-breakpoint
CREATE FUNCTION sextant_generation_apply() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP='INSERT' THEN
    INSERT INTO credit_ledger(id,user_id,amount,kind,source_key,action,created_at)
      VALUES ('reserve:'||NEW.id,NEW.user_id,-NEW.cost,'reserve','reserve:'||NEW.id,'ai-'||NEW.kind,NEW.created_at);
  ELSIF NEW.status IN ('succeeded','failed') THEN
    INSERT INTO credit_ledger(id,user_id,amount,kind,source_key,action,created_at)
      VALUES ('settle:'||NEW.id,NEW.user_id,CASE WHEN NEW.status='failed' THEN NEW.cost ELSE 0 END,
        CASE WHEN NEW.status='failed' THEN 'release' ELSE 'commit' END,'settle:'||NEW.id,'ai-'||NEW.kind,NEW.updated_at);
    IF NEW.status='succeeded' THEN
      INSERT INTO usage_event(id,user_id,action,credits_used,metadata,created_at)
        VALUES ('generation:'||NEW.id,NEW.user_id,'ai-'||NEW.kind,NEW.cost,NULL,to_timestamp(NEW.updated_at/1000.0));
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER generation_task_apply AFTER INSERT OR UPDATE ON generation_task FOR EACH ROW EXECUTE FUNCTION sextant_generation_apply();
