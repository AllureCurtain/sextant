CREATE TABLE analytics_preference (
 user_id text PRIMARY KEY REFERENCES "user"(id) ON DELETE CASCADE,
 granted integer NOT NULL,
 campaign text,
 updated_at integer NOT NULL,
 activated_at integer
);

--> statement-breakpoint
CREATE TABLE analytics_event (id text PRIMARY KEY, user_id text NOT NULL REFERENCES "user"(id) ON DELETE CASCADE, created_at integer NOT NULL);
