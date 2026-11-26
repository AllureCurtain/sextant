CREATE TABLE "checkout_request" (
	"id" text PRIMARY KEY NOT NULL,
	"user_id" text NOT NULL,
	"request_key" text NOT NULL,
	"order_id" text NOT NULL
);
--> statement-breakpoint
ALTER TABLE "checkout_request" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "billing_order" ADD COLUMN "checkout_expires_at" bigint;--> statement-breakpoint
ALTER TABLE "checkout_request" ADD CONSTRAINT "checkout_request_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "checkout_request" ADD CONSTRAINT "checkout_request_order_id_billing_order_id_fk" FOREIGN KEY ("order_id") REFERENCES "public"."billing_order"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "checkout_request_user_key" ON "checkout_request" USING btree ("user_id","request_key");
--> statement-breakpoint
INSERT INTO checkout_request (id,user_id,request_key,order_id)
SELECT 'checkout:' || id,user_id,request_key,id FROM billing_order WHERE user_id IS NOT NULL;
