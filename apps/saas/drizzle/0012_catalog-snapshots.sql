ALTER TABLE billing_order ADD COLUMN plan_id text;
--> statement-breakpoint
ALTER TABLE billing_order ADD COLUMN interval text CHECK (interval IS NULL OR interval IN ('month','year'));
--> statement-breakpoint
UPDATE billing_order SET plan_id='pro',interval='month' WHERE mode='subscription';
