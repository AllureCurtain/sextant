CREATE TABLE analytics_preference (
 user_id text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
 granted boolean NOT NULL,
 campaign text,
 updated_at bigint NOT NULL,
 activated_at bigint
);

--> statement-breakpoint
CREATE TABLE analytics_event (id text PRIMARY KEY, user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE, created_at bigint NOT NULL);

--> statement-breakpoint
ALTER TABLE analytics_preference ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE analytics_event ENABLE ROW LEVEL SECURITY;
