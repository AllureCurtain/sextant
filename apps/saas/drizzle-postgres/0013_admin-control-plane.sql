ALTER TABLE "admin_api_key" ADD COLUMN "last_used_at" bigint;--> statement-breakpoint
ALTER TABLE "admin_audit_log" ADD COLUMN "target_type" text;--> statement-breakpoint
ALTER TABLE "admin_audit_log" ADD COLUMN "target_id" text;--> statement-breakpoint
ALTER TABLE "admin_audit_log" ADD COLUMN "reason" text;--> statement-breakpoint
ALTER TABLE "admin_audit_log" ADD COLUMN "before_json" text;--> statement-breakpoint
ALTER TABLE "admin_audit_log" ADD COLUMN "after_json" text;--> statement-breakpoint
ALTER TABLE "admin_audit_log" ADD COLUMN "idempotency_key" text;--> statement-breakpoint
ALTER TABLE "admin_audit_log" ADD COLUMN "approval_id" text;--> statement-breakpoint
CREATE INDEX "admin_audit_actor_time_idx" ON "admin_audit_log" USING btree ("actor_id","created_at","id");--> statement-breakpoint
CREATE INDEX "admin_audit_target_time_idx" ON "admin_audit_log" USING btree ("target_type","target_id","created_at");--> statement-breakpoint
CREATE INDEX "admin_audit_op_time_idx" ON "admin_audit_log" USING btree ("operation","created_at");--> statement-breakpoint
ALTER TABLE "api_key" ADD COLUMN "scopes" text;--> statement-breakpoint
CREATE TABLE "admin_idempotency" (
	"id" text PRIMARY KEY NOT NULL,
	"actor_id" text NOT NULL,
	"operation" text NOT NULL,
	"idempotency_key" text NOT NULL,
	"payload_hash" text NOT NULL,
	"status" text NOT NULL,
	"response_status" integer,
	"response_json" text,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	"expires_at" bigint NOT NULL,
	CONSTRAINT "admin_idempotency_status_valid" CHECK ("status" IN ('in_progress','completed','failed'))
);--> statement-breakpoint
ALTER TABLE "admin_idempotency" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE UNIQUE INDEX "admin_idempotency_scope_unique" ON "admin_idempotency" USING btree ("actor_id","operation","idempotency_key");--> statement-breakpoint
CREATE INDEX "admin_idempotency_expires_idx" ON "admin_idempotency" USING btree ("expires_at");--> statement-breakpoint
CREATE TABLE "admin_approval" (
	"id" text PRIMARY KEY NOT NULL,
	"operation" text NOT NULL,
	"risk_tier" text NOT NULL,
	"target_type" text NOT NULL,
	"target_id" text NOT NULL,
	"payload_json" text NOT NULL,
	"payload_hash" text NOT NULL,
	"reason" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"requester_id" text NOT NULL,
	"requester_key_id" text,
	"requester_channel" text NOT NULL,
	"idempotency_key" text,
	"reviewer_id" text,
	"review_note" text,
	"reviewed_at" bigint,
	"execution_lease" text,
	"execution_lease_until" bigint,
	"executed_at" bigint,
	"result_json" text,
	"error_text" text,
	"expires_at" bigint NOT NULL,
	"created_at" bigint NOT NULL,
	"updated_at" bigint NOT NULL,
	CONSTRAINT "admin_approval_reviewer_check" CHECK (
		"risk_tier" IN ('L2','L3')
		AND "status" IN ('pending','approved','rejected','expired','executing','executed','failed')
		AND "requester_channel" IN ('session','api','mcp')
		AND ("reviewer_id" IS NULL OR "requester_channel" IN ('api','mcp') OR "reviewer_id" <> "requester_id")
	)
);--> statement-breakpoint
ALTER TABLE "admin_approval" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE INDEX "admin_approval_status_created_idx" ON "admin_approval" USING btree ("status","created_at","id");--> statement-breakpoint
CREATE INDEX "admin_approval_requester_idx" ON "admin_approval" USING btree ("requester_id","created_at");--> statement-breakpoint
CREATE INDEX "admin_approval_target_idx" ON "admin_approval" USING btree ("target_type","target_id","status");--> statement-breakpoint
CREATE INDEX "admin_approval_expires_idx" ON "admin_approval" USING btree ("status","expires_at");--> statement-breakpoint
CREATE INDEX "admin_approval_idem_idx" ON "admin_approval" USING btree ("requester_id","operation","idempotency_key");--> statement-breakpoint
CREATE TABLE "app_setting" (
	"key" text PRIMARY KEY NOT NULL,
	"value_json" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"description" text,
	"updated_by" text,
	"updated_at" bigint NOT NULL,
	CONSTRAINT "app_setting_version_positive" CHECK ("version" >= 1)
);--> statement-breakpoint
ALTER TABLE "app_setting" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "app_setting" ADD CONSTRAINT "app_setting_updated_by_user_id_fk" FOREIGN KEY ("updated_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "app_setting_updated_idx" ON "app_setting" USING btree ("updated_at");--> statement-breakpoint
CREATE INDEX "user_created_idx" ON "user" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "billing_order_status_created_idx" ON "billing_order" USING btree ("status","created_at","id");--> statement-breakpoint
CREATE INDEX "billing_order_created_idx" ON "billing_order" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "billing_subscription_status_event_idx" ON "billing_subscription" USING btree ("status","event_created","id");--> statement-breakpoint
CREATE INDEX "billing_subscription_user_idx" ON "billing_subscription" USING btree ("user_id","event_created");--> statement-breakpoint
CREATE INDEX "billing_subscription_order_idx" ON "billing_subscription" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "settled_payment_order_idx" ON "settled_payment" USING btree ("order_id");--> statement-breakpoint
CREATE INDEX "settled_payment_created_idx" ON "settled_payment" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "credit_ledger_kind_created_idx" ON "credit_ledger" USING btree ("kind","created_at","id");--> statement-breakpoint
CREATE INDEX "credit_ledger_created_idx" ON "credit_ledger" USING btree ("created_at","id");--> statement-breakpoint
CREATE INDEX "credit_grant_active_exp_idx" ON "credit_grant" USING btree ("expires_at","remaining_amount");--> statement-breakpoint
CREATE INDEX "generation_task_created_idx" ON "generation_task" USING btree ("created_at","status");
