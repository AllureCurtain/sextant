CREATE TABLE `generation_task` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`request_key` text NOT NULL,
	`input_hash` text NOT NULL,
	`kind` text NOT NULL,
	`model` text NOT NULL,
	`input` text NOT NULL,
	`status` text NOT NULL,
	`result` text,
	`error` text,
	`lease` text,
	`cost` integer NOT NULL,
	`attempts` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	`lease_until` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `generation_task_user_request` ON `generation_task` (`user_id`,`request_key`);--> statement-breakpoint
CREATE INDEX `generation_task_pending` ON `generation_task` (`status`,`created_at`);
--> statement-breakpoint
CREATE TRIGGER generation_task_validate BEFORE INSERT ON generation_task BEGIN
  SELECT CASE WHEN NEW.status<>'queued' OR NEW.cost<>1 OR NEW.attempts<>0 OR NEW.lease IS NOT NULL OR NEW.result IS NOT NULL THEN RAISE(ABORT,'invalid generation reservation') END;
  SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM entitlement WHERE user_id=NEW.user_id AND credits>=NEW.cost AND credit_debt=0) THEN RAISE(ABORT,'insufficient generation credits') END;
END;
--> statement-breakpoint
CREATE TRIGGER generation_task_reserve AFTER INSERT ON generation_task BEGIN
  INSERT INTO credit_ledger(id,user_id,amount,kind,source_key,action,created_at)
    VALUES ('reserve:'||NEW.id,NEW.user_id,-NEW.cost,'reserve','reserve:'||NEW.id,'ai-'||NEW.kind,NEW.created_at);
END;
--> statement-breakpoint
CREATE TRIGGER generation_task_transition BEFORE UPDATE ON generation_task BEGIN
  SELECT CASE WHEN NEW.id<>OLD.id OR NEW.kind<>OLD.kind OR NEW.model<>OLD.model OR NEW.created_at<>OLD.created_at OR NEW.expires_at<>OLD.expires_at OR NEW.user_id<>OLD.user_id OR NEW.cost<>OLD.cost OR NEW.input_hash<>OLD.input_hash OR NEW.request_key<>OLD.request_key THEN RAISE(ABORT,'immutable generation identity') END;
  SELECT CASE WHEN NOT ((OLD.status='queued' AND NEW.status IN ('running','failed')) OR (OLD.status='running' AND NEW.status IN ('succeeded','failed'))) THEN RAISE(ABORT,'invalid generation transition') END;
  SELECT CASE WHEN NEW.status='succeeded' AND (NEW.result IS NULL OR length(NEW.result)=0) THEN RAISE(ABORT,'missing generation result') END;
END;
--> statement-breakpoint
CREATE TRIGGER generation_task_settle AFTER UPDATE OF status ON generation_task WHEN NEW.status IN ('succeeded','failed') BEGIN
  INSERT INTO credit_ledger(id,user_id,amount,kind,source_key,action,created_at)
    VALUES ('settle:'||NEW.id,NEW.user_id,CASE WHEN NEW.status='failed' THEN NEW.cost ELSE 0 END,
      CASE WHEN NEW.status='failed' THEN 'release' ELSE 'commit' END,'settle:'||NEW.id,'ai-'||NEW.kind,NEW.updated_at);
  INSERT INTO usage_event(id,user_id,action,credits_used,metadata,created_at)
    SELECT 'generation:'||NEW.id,NEW.user_id,'ai-'||NEW.kind,NEW.cost,NULL,NEW.updated_at WHERE NEW.status='succeeded';
END;
