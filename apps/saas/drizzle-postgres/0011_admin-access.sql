CREATE TABLE "admin_api_key" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"name" text NOT NULL,
	"key_hash" text NOT NULL,
	"scopes" text NOT NULL,
	"created_at" bigint NOT NULL,
	"expires_at" bigint NOT NULL,
	"revoked_at" bigint,
	CONSTRAINT "admin_api_key_key_hash_unique" UNIQUE("key_hash")
);--> statement-breakpoint
ALTER TABLE "admin_api_key" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "admin_audit_log" (
	"id" text PRIMARY KEY NOT NULL,
	"actor_id" text NOT NULL,
	"key_id" text,
	"channel" text NOT NULL,
	"operation" text NOT NULL,
	"outcome" text NOT NULL,
	"request_id" text NOT NULL,
	"created_at" bigint NOT NULL
);--> statement-breakpoint
ALTER TABLE "admin_audit_log" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "admin_api_key" ADD CONSTRAINT "admin_api_key_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "admin_key_owner_idx" ON "admin_api_key" USING btree ("user_id","created_at");--> statement-breakpoint
CREATE INDEX "admin_audit_time_idx" ON "admin_audit_log" USING btree ("created_at","id");
