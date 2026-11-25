CREATE TABLE "payment_alert" (
	"id" text PRIMARY KEY NOT NULL,
	"provider" text NOT NULL,
	"target" text NOT NULL,
	"product_name" text NOT NULL,
	"amount_cents" bigint NOT NULL,
	"currency" text NOT NULL,
	"status" text DEFAULT 'pending' NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"available_at" bigint NOT NULL,
	"lease_until" bigint DEFAULT 0 NOT NULL,
	"lease" text,
	"error" text,
	"created_at" bigint NOT NULL
);
--> statement-breakpoint
ALTER TABLE "payment_alert" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "payment_alert" ADD CONSTRAINT "payment_alert_id_settled_payment_id_fk" FOREIGN KEY ("id") REFERENCES "public"."settled_payment"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "payment_alert_due_idx" ON "payment_alert" USING btree ("status","available_at");
