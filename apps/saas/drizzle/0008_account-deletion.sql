ALTER TABLE `user` ADD `deletion_started_at` integer;
--> statement-breakpoint
CREATE TRIGGER user_file_active_owner BEFORE INSERT ON user_file BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM "user" WHERE id=NEW.user_id AND deletion_started_at IS NULL) THEN RAISE(ABORT,'account unavailable') END;
END;

--> statement-breakpoint
CREATE TRIGGER billing_order_active_owner BEFORE INSERT ON billing_order BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM "user" WHERE id=NEW.user_id AND deletion_started_at IS NULL) THEN RAISE(ABORT,'account unavailable') END;
END;

--> statement-breakpoint
CREATE TRIGGER generation_task_active_owner BEFORE INSERT ON generation_task BEGIN
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM "user" WHERE id=NEW.user_id AND deletion_started_at IS NULL) THEN RAISE(ABORT,'account unavailable') END;
END;
