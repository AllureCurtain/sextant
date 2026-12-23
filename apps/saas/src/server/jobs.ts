import { z } from "zod";
import { waitUntil } from "cloudflare:workers";
import { getEnv } from "./env";
import { saveMaintenanceCursor } from "./maintenance-cursor";
import {
  deliverMail,
  mailProvider,
  mailSchema,
  validateRecipient,
  type MailInput,
} from "./email-delivery";

export const queueMessageSchema = z.strictObject({ version: z.literal(1), id: z.uuid() });
const jobSchema = z.strictObject({
  version: z.literal(1),
  id: z.uuid(),
  provider: z.enum(["test", "resend", "cloudflare"]),
  status: z.enum(["pending", "processing", "sent", "failed", "expired"]),
  attempts: z.number().int().min(0).max(6),
  createdAt: z.number().int(),
  expiresAt: z.number().int(),
  availableAt: z.number().int(),
  leaseUntil: z.number().int(),
  enqueueAfter: z.number().int(),
  mail: mailSchema.optional(),
});
type Job = z.infer<typeof jobSchema>;
const PREFIX = "_jobs/v1/";
const LEASE_MS = 120_000;
const RETAIN_MS = 24 * 60 * 60 * 1000;
const event = (name: string) => console.error(JSON.stringify({ event: name }));
const key = (id: string) => `${PREFIX}${id}.json`;
async function read(id: string) {
  const object = await getEnv().BUCKET.get(key(id));
  if (!object) return null;
  return { job: jobSchema.parse(await object.json()), etag: object.etag };
}
async function write(job: Job, etag?: string) {
  return getEnv().BUCKET.put(key(job.id), JSON.stringify(job), {
    onlyIf: etag ? { etagMatches: etag } : { etagDoesNotMatch: "*" },
  });
}

/** Persist before publishing: a queue outage leaves recoverable work for Cron. */
export async function enqueueMail(input: MailInput, ttlMs = 45 * 60 * 1000) {
  const env = getEnv(),
    provider = mailProvider();
  const mail = mailSchema.parse({ ...input, from: env.EMAIL_FROM ?? input.from });
  validateRecipient(mail, provider);
  const now = Date.now();
  const job: Job = {
    version: 1,
    id: crypto.randomUUID(),
    provider,
    status: "pending",
    attempts: 0,
    createdAt: now,
    expiresAt: now + Math.min(ttlMs, 23 * 60 * 60 * 1000),
    availableAt: now,
    leaseUntil: 0,
    enqueueAfter: now + 5 * 60 * 1000,
    mail,
  };
  if (!(await write(job))) throw new Error("Outbox persistence failed");
  if (env.JOBS) {
    try {
      await env.JOBS.send({ version: 1, id: job.id });
    } catch {
      event("job_publish_failed");
    }
  } else if (
    (env.APP_ENV === "test" || env.APP_ENV === "development") &&
    /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(env.PUBLIC_SITE_URL)
  ) {
    waitUntil(processJob(job.id).catch(() => event("job_delivery_failed")));
  } else event("jobs_binding_unavailable");
}

/** R2 conditional writes serialize leases; provider idempotency covers ambiguous delivery. */
export async function processJob(id: string): Promise<"ack" | "retry"> {
  const current = await read(id);
  if (!current) return "ack";
  const { job, etag } = current,
    now = Date.now();
  if (job.status === "sent" || job.status === "expired") return "ack";
  if (job.expiresAt <= now) {
    await write({ ...job, status: "expired", mail: undefined }, etag);
    return "ack";
  }
  if (job.status === "failed") return "retry";
  if (job.availableAt > now || (job.status === "processing" && job.leaseUntil > now))
    return "retry";
  if (job.attempts >= 6) {
    await write({ ...job, status: "failed" }, etag);
    event("job_failed");
    return "retry";
  }
  const claimed: Job = {
    ...job,
    status: "processing",
    attempts: job.attempts + 1,
    leaseUntil: now + LEASE_MS,
  };
  const lease = await write(claimed, etag);
  if (!lease) return "retry";
  try {
    if (!claimed.mail) throw new Error("Missing private payload");
    await deliverMail(claimed.mail, claimed.provider, claimed.id);
    if (!(await write({ ...claimed, status: "sent", mail: undefined, leaseUntil: 0 }, lease.etag)))
      return "retry";
    console.log(JSON.stringify({ event: "job_delivered" }));
    return "ack";
  } catch {
    const failed = claimed.attempts >= 6;
    await write(
      {
        ...claimed,
        status: failed ? "failed" : "pending",
        leaseUntil: 0,
        availableAt: Date.now() + Math.min(900, 30 * 2 ** (claimed.attempts - 1)) * 1000,
      },
      lease.etag,
    );
    event(failed ? "job_failed" : "job_retry");
    return "retry";
  }
}

export async function consumeJobs(batch: MessageBatch<unknown>) {
  for (const message of batch.messages) {
    const parsed = queueMessageSchema.safeParse(message.body);
    if (!parsed.success) {
      event("job_invalid_message");
      message.ack();
      continue;
    }
    try {
      if ((await processJob(parsed.data.id)) === "ack") message.ack();
      else
        message.retry({ delaySeconds: Math.min(900, 30 * 2 ** Math.min(message.attempts - 1, 5)) });
    } catch {
      event("job_processing_unavailable");
      message.retry({ delaySeconds: 60 });
    }
  }
}

/** Inspect one bounded page; cursor storage lets large outboxes make progress. */
export async function maintainJobs() {
  const env = getEnv(),
    now = Date.now();
  const cursor = (await env.KV?.get("maintenance:jobs:cursor")) ?? undefined;
  const objects = await env.BUCKET.list({ prefix: PREFIX, limit: 50, cursor });
  let published = 0,
    failed = 0;
  for (const object of objects.objects) {
    const id = object.key.slice(PREFIX.length, -5);
    if (!z.uuid().safeParse(id).success) continue;
    try {
      const current = await read(id);
      if (!current) continue;
      const { job, etag } = current;
      if (job.expiresAt + RETAIN_MS < now) {
        await env.BUCKET.delete(object.key);
        continue;
      }
      if (job.expiresAt <= now) {
        if (job.mail) await write({ ...job, status: "expired", mail: undefined }, etag);
        continue;
      }
      if (job.status === "failed") {
        failed++;
        continue;
      }
      if (
        job.status === "sent" ||
        job.availableAt > now ||
        job.enqueueAfter > now ||
        (job.status === "processing" && job.leaseUntil > now)
      )
        continue;
      if (!env.JOBS) {
        failed++;
        continue;
      }
      const claimed = await write({ ...job, enqueueAfter: now + 5 * 60 * 1000 }, etag);
      if (!claimed) continue;
      await env.JOBS.send({ version: 1, id });
      published++;
    } catch {
      failed++;
    }
  }
  await saveMaintenanceCursor(
    env.KV,
    "maintenance:jobs:cursor",
    cursor,
    objects.truncated ? objects.cursor : undefined,
  );
  console.log(JSON.stringify({ event: "job_maintenance", published, failed }));
  if (failed) event("job_backlog_attention");
  return { published, failed };
}

/** Explicit operator replay preserves the original provider idempotency key and expiry. */
export async function retryJob(id: string) {
  const current = await read(id);
  if (!current) return "missing" as const;
  const { job, etag } = current;
  if (job.expiresAt <= Date.now() || !job.mail) return "expired" as const;
  if (job.status !== "failed") return "busy" as const;
  if (
    !(await write(
      {
        ...job,
        status: "pending",
        attempts: 0,
        availableAt: Date.now(),
        leaseUntil: 0,
        enqueueAfter: 0,
      },
      etag,
    ))
  )
    return "busy" as const;
  try {
    await getEnv().JOBS?.send({ version: 1, id });
  } catch {
    event("job_publish_failed");
  }
  return "queued" as const;
}

/** Never return mail payloads, addresses, object keys or delivery leases. */
export async function listJobMetadata(cursor?: string, query?: string) {
  const page = query ? null : await getEnv().BUCKET.list({ prefix: PREFIX, limit: 20, cursor });
  const ids = query
    ? [query]
    : (page?.objects ?? []).map((object) => object.key.slice(PREFIX.length, -5));
  const rows = [];
  for (const id of ids) {
    if (!z.uuid().safeParse(id).success) continue;
    const item = await read(id);
    if (!item) continue;
    const { provider, status, attempts, createdAt, expiresAt } = item.job;
    rows.push({ id, provider, status, attempts, createdAt, expiresAt });
  }
  return { rows, next: page?.truncated ? page.cursor : null };
}
