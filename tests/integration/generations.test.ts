import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";
import { api, balance, entries, register, sql, origin, type Account } from "./helpers";
const start = (account: Account, text: string, key = crypto.randomUUID()) =>
  api(account, "ai/tasks", "POST", { kind: "summarize", text }, { "Idempotency-Key": key });
async function terminal(account: Account, id: string) {
  for (let i = 0; i < 40; i++) {
    const response = await api(account, `ai/tasks/${id}`);
    if (response.status === 429) {
      await new Promise((r) => setTimeout(r, 200));
      continue;
    }
    const task = await response.json();
    if (task.status === "succeeded" || task.status === "failed") return task;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Generation did not settle");
}
test("concurrent duplicate submissions reserve once, persist output and remain owner-scoped", async () => {
  const account = await register(),
    other = await register(),
    key = crypto.randomUUID();
  const results = await Promise.all(
    Array.from({ length: 5 }, () => start(account, "SLOW_FIXTURE source", key)),
  );
  expect(results.every((r) => r.status === 202)).toBe(true);
  const tasks = await Promise.all(results.map((r) => r.json()));
  expect(new Set(tasks.map((t) => t.id)).size).toBe(1);
  const id = tasks[0].id;
  expect((await api(other, `ai/tasks/${id}`)).status).toBe(404);
  expect((await start(account, "Different source", key)).status).toBe(409);
  const final = await terminal(account, id);
  expect(final.status).toBe("succeeded");
  expect(final.result).toContain("Fixture summary");
  expect((await balance(account)).credits).toBe(9);
  const ledger = (await entries(account)).entries;
  expect(ledger.filter((e: { kind: string }) => e.kind === "reserve")).toHaveLength(1);
  expect(ledger.filter((e: { kind: string }) => e.kind === "commit")).toHaveLength(1);
  const rows = await sql(`SELECT input,attempts FROM generation_task WHERE id='${id}'`);
  expect(rows[0]).toMatchObject({ input: "", attempts: 1 });
  const again = await start(account, "SLOW_FIXTURE source", key);
  expect((await again.json()).id).toBe(id);
  expect((await balance(account)).credits).toBe(9);
}, 20000);
test.each(["FAIL_FIXTURE", "EMPTY_FIXTURE"])(
  "invalid inference releases credit exactly once: %s",
  async (text) => {
    const account = await register(),
      key = crypto.randomUUID();
    const created = await start(account, text, key);
    expect(created.status).toBe(202);
    const { id } = await created.json();
    const task = await terminal(account, id);
    expect(task.status).toBe("failed");
    expect(task.result).toBeNull();
    expect((await balance(account)).credits).toBe(10);
    await start(account, text, key);
    expect(
      (await entries(account)).entries.filter((e: { kind: string }) => e.kind === "release"),
    ).toHaveLength(1);
  },
  20000,
);
test("reservation races cannot overspend the final credit", async () => {
  const account = await register();
  await balance(account);
  await sql(
    `INSERT INTO credit_ledger (id,user_id,amount,kind,source_key,created_at)
    VALUES ('fixture-last-${account.userId}','${account.userId}',-9,'fixture','fixture-last-${account.userId}',${Date.now()})`,
  );
  const responses = await Promise.all(
    Array.from({ length: 4 }, () => start(account, "SLOW_FIXTURE last credit")),
  );
  expect(responses.filter((r) => r.status === 202)).toHaveLength(1);
  expect(responses.filter((r) => r.status === 402)).toHaveLength(3);
  const created = await responses.find((r) => r.status === 202)!.json();
  await terminal(account, created.id);
  expect((await balance(account)).credits).toBe(0);
}, 20000);
test("database transitions reject stale leases and terminal mutation", async () => {
  const account = await register();
  const response = await start(account, "SLOW_FIXTURE lease");
  const { id } = await response.json();
  await terminal(account, id);
  await expect(
    sql(`UPDATE generation_task SET status='failed' WHERE id='${id}'`),
  ).rejects.toThrow();
  expect((await balance(account)).credits).toBe(9);
});

const maintenance = async () => {
  const response = await fetch(
    `${origin}/cdn-cgi/handler/scheduled?cron=${encodeURIComponent("*/5 * * * *")}`,
  );
  expect(response.status).toBe(200);
};
async function unpublished(account: Account, expired = false) {
  await balance(account);
  const id = crypto.randomUUID();
  const now = Date.now();
  const input = JSON.stringify({ kind: "summarize", text: "Recovered fixture" });
  await sql(`INSERT INTO generation_task
    (id,user_id,request_key,input_hash,kind,model,input,status,cost,attempts,created_at,updated_at,expires_at,lease_until)
    VALUES ('${id}','${account.userId}','${crypto.randomUUID()}','fixture','summarize','@cf/meta/llama-3.3-70b-instruct-fp8-fast','${input}','queued',1,0,${now},${now},${expired ? now - 1 : now + 900000},0)`);
  return id;
}

test("scheduled recovery publishes persisted work without another reservation", async () => {
  const account = await register();
  const id = await unpublished(account);
  expect((await balance(account)).credits).toBe(9);
  await maintenance();
  expect((await terminal(account, id)).status).toBe("succeeded");
  await maintenance();
  const ledger = (await entries(account)).entries;
  expect(ledger.filter((e: { kind: string }) => e.kind === "reserve")).toHaveLength(1);
  expect(ledger.filter((e: { kind: string }) => e.kind === "commit")).toHaveLength(1);
  expect((await balance(account)).credits).toBe(9);
}, 20000);

test.each(["permanent", "temporary", "expired"])(
  "%s bans are checked when persisted generation reaches the consumer",
  async (ban) => {
    const account = await register();
    const id = await unpublished(account);
    const postgres = process.env.SEXTANT_TEST_DATABASE === "postgres";
    const expiry = ban === "permanent" ? null : Date.now() + (ban === "expired" ? -60000 : 60000);
    await sql(
      `UPDATE "user" SET banned=${postgres ? "true" : "1"},ban_expires=${
        expiry === null ? "NULL" : postgres ? `to_timestamp(${expiry}/1000.0)` : expiry
      } WHERE id='${account.userId}'`,
    );
    const calls = () => fetch("http://127.0.0.1:3402/stats").then((r) => r.json());
    const before = (await calls()).calls;
    await maintenance();
    await expect
      .poll(
        async () => (await sql(`SELECT status FROM generation_task WHERE id='${id}'`))[0].status,
        // Queue batching alone can take one second before inference and database settlement.
        { timeout: 10_000 },
      )
      .toBe(ban === "expired" ? "succeeded" : "failed");
    await maintenance();
    const [task] = await sql(`SELECT input,result,error,
      (SELECT credits FROM entitlement WHERE user_id=t.user_id) AS credits,
      (SELECT count(*) FROM credit_ledger WHERE user_id=t.user_id AND kind='reserve') AS reserves,
      (SELECT count(*) FROM credit_ledger WHERE user_id=t.user_id AND kind='commit') AS commits,
      (SELECT count(*) FROM credit_ledger WHERE user_id=t.user_id AND kind='release') AS releases,
      (SELECT count(*) FROM user_file WHERE user_id=t.user_id) AS files,
      (SELECT count(*) FROM usage_event WHERE user_id=t.user_id) AS usage
      FROM generation_task t WHERE id='${id}'`);
    expect(task.input).toBe("");
    expect(task.error).toBe(ban === "expired" ? null : "account_unavailable");
    expect((await calls()).calls - before).toBe(ban === "expired" ? 1 : 0);
    expect(task.credits).toBe(ban === "expired" ? 9 : 10);
    expect(task.reserves).toBe(1);
    expect(task.commits).toBe(ban === "expired" ? 1 : 0);
    expect(task.releases).toBe(ban === "expired" ? 0 : 1);
    expect(task.usage).toBe(ban === "expired" ? 1 : 0);
    expect(task.files).toBe(0);
    if (ban !== "expired") expect(task.result).toBeNull();
  },
  30000,
);

test.each(["queued", "running"])(
  "expired %s work releases once and fences late completion",
  async (status) => {
    const account = await register();
    const id = await unpublished(account, status === "queued");
    if (status === "running")
      await sql(
        `UPDATE generation_task SET status='running',lease='old-lease',attempts=1,lease_until=1 WHERE id='${id}'`,
      );
    await maintenance();
    expect((await terminal(account, id)).status).toBe("failed");
    expect((await balance(account)).credits).toBe(10);
    expect(
      await sql(
        `UPDATE generation_task SET status='succeeded',result='late result' WHERE id='${id}' AND status='running' AND lease='old-lease' AND lease_until>${Date.now()} RETURNING id`,
      ),
    ).toEqual([]);
    await maintenance();
    expect(
      (await entries(account)).entries.filter((e: { kind: string }) => e.kind === "release"),
    ).toHaveLength(1);
  },
  20000,
);

test("concurrent submissions respect the per-user pending limit", async () => {
  const account = await register();
  const responses = await Promise.all(
    Array.from({ length: 4 }, () => start(account, "SLOW_FIXTURE capacity")),
  );
  expect(responses.filter((r) => r.status === 202)).toHaveLength(3);
  expect(responses.filter((r) => r.status === 429)).toHaveLength(1);
  for (const response of responses.filter((r) => r.status === 202))
    await terminal(account, (await response.json()).id);
  expect((await balance(account)).credits).toBe(7);
}, 20000);

test("validation and retired endpoints cannot create charges, and task lists are private", async () => {
  const account = await register();
  expect(
    (await api(account, "ai/tasks", "POST", { kind: "summarize", text: "source" })).status,
  ).toBe(400);
  expect((await start(account, "x".repeat(16001))).status).toBe(400);
  expect((await start(account, "x".repeat(70000))).status).toBe(413);
  expect((await api(account, "ai/edit-image", "POST", {})).status).toBe(410);
  expect((await fetch(`${origin}/api/ai/tasks`)).status).toBe(401);
  const list = await api(account, "ai/tasks");
  expect(list.headers.get("cache-control")).toBe("no-store");
  expect(await list.json()).toEqual([]);
  expect((await balance(account)).credits).toBe(10);
});

test.each(["taglines", "decision"])(
  "saved %s keeps ownership, idempotency and one-credit settlement",
  async (kind) => {
    const account = await register(),
      other = await register(),
      key = crypto.randomUUID();
    const input = {
      kind,
      text: "SLOW_FIXTURE a launch tool with checkout errors",
      ...(kind === "decision" ? { decisionModel: "clef-flash" } : {}),
    };
    const create = () => api(account, "ai/tasks", "POST", input, { "Idempotency-Key": key });
    const responses = await Promise.all([create(), create()]);
    expect(responses.map((r) => r.status)).toEqual([202, 202]);
    const [first, second] = await Promise.all(responses.map((r) => r.json()));
    expect(second.id).toBe(first.id);
    const task = await terminal(account, first.id);
    expect(task.status).toBe("succeeded");
    const result = JSON.parse(task.result);
    if (kind === "taglines") expect(result.taglines).toHaveLength(5);
    else
      expect(result).toMatchObject({
        model: "clef-flash",
        answers: { team: { choice: "technical" }, severity: { score: 2.7 } },
      });
    expect((await api(other, `ai/tasks/${task.id}`)).status).toBe(404);
    expect((await (await create()).json()).result).toBe(task.result);
    expect((await balance(account)).credits).toBe(9);
    const ledger = (await entries(account)).entries;
    expect(ledger.filter((e: { kind: string }) => e.kind === "reserve")).toHaveLength(1);
    expect(ledger.filter((e: { kind: string }) => e.kind === "commit")).toHaveLength(1);
    expect(await sql(`SELECT input FROM generation_task WHERE id='${task.id}'`)).toEqual([
      { input: "" },
    ]);
  },
  20000,
);

test.each(["taglines", "decision"])(
  "malformed %s provider output refunds once",
  async (kind) => {
    const account = await register(),
      key = crypto.randomUUID();
    const create = () =>
      api(
        account,
        "ai/tasks",
        "POST",
        { kind, text: "INVALID_FIXTURE output" },
        { "Idempotency-Key": key },
      );
    const created = await create();
    expect(created.status).toBe(202);
    const task = await terminal(account, (await created.json()).id);
    expect(task.status).toBe("failed");
    expect(task.result).toBeNull();
    await create();
    expect((await balance(account)).credits).toBe(10);
    expect(
      (await entries(account)).entries.filter((e: { kind: string }) => e.kind === "release"),
    ).toHaveLength(1);
  },
  20000,
);

async function uploadCaptionImage(account: Account, valid = true) {
  const { readFileSync } = await import("node:fs");
  const form = new FormData();
  form.set(
    "file",
    new Blob(
      [
        valid
          ? readFileSync(new URL("../fixtures/caption.png", import.meta.url))
          : new Uint8Array(100),
      ],
      { type: "image/png" },
    ),
    "caption.png",
  );
  const { "Content-Type": _type, ...headers } = account.headers;
  const response = await fetch(`${origin}/api/files/upload`, {
    method: "POST",
    headers,
    body: form,
  });
  expect(response.status).toBe(201);
  return (await response.json()).id as string;
}
test("captioning uses owned images, persists text and replays after source deletion", async () => {
  const owner = await register(),
    other = await register();
  const fileId = await uploadCaptionImage(owner),
    key = crypto.randomUUID();
  const input = {
    kind: "caption",
    text: "SLOW_FIXTURE describe this image",
    fileId,
    captionStyle: "alt-text",
  };
  const create = () => api(owner, "ai/tasks", "POST", input, { "Idempotency-Key": key });
  const responses = await Promise.all([create(), create()]);
  expect(responses.map((r) => r.status)).toEqual([202, 202]);
  const tasks = await Promise.all(responses.map((r) => r.json()));
  expect(tasks[0].id).toBe(tasks[1].id);
  const task = await terminal(owner, tasks[0].id);
  expect(task.status).toBe("succeeded");
  expect(task.result).toContain("teal sailboat");
  expect((await api(other, `ai/tasks/${task.id}`)).status).toBe(404);
  expect((await api(other, `files/${fileId}/download`)).status).toBe(404);
  expect((await api(owner, `files/${fileId}`, "DELETE")).status).toBe(200);
  expect((await (await create()).json()).result).toBe(task.result);
  expect((await balance(owner)).credits).toBe(9);
  const ledger = (await entries(owner)).entries;
  expect(ledger.filter((e: { kind: string }) => e.kind === "reserve")).toHaveLength(1);
  expect(ledger.filter((e: { kind: string }) => e.kind === "commit")).toHaveLength(1);
  expect(await sql(`SELECT input FROM generation_task WHERE id='${task.id}'`)).toEqual([
    { input: "" },
  ]);
}, 20000);
test.each(["missing", "unowned", "malformed", "truncated", "unready"])(
  "caption %s input or output fails and refunds once",
  async (mode) => {
    const owner = await register();
    const fileId =
      mode === "missing"
        ? crypto.randomUUID()
        : await uploadCaptionImage(
            mode === "unowned" ? await register() : owner,
            mode !== "malformed",
          );
    if (mode === "unready")
      await sql(`UPDATE user_file SET status='deleting' WHERE id='${fileId}'`);
    const input = {
      kind: "caption",
      fileId,
      text: mode === "truncated" ? "INVALID_FIXTURE" : "Describe this image.",
    };
    const key = crypto.randomUUID();
    const create = () => api(owner, "ai/tasks", "POST", input, { "Idempotency-Key": key });
    const first = await create();
    expect(first.status).toBe(202);
    const task = await terminal(owner, (await first.json()).id);
    expect(task.status).toBe("failed");
    expect(task.result).toBeNull();
    await create();
    expect((await balance(owner)).credits).toBe(10);
    expect(
      (await entries(owner)).entries.filter((e: { kind: string }) => e.kind === "release"),
    ).toHaveLength(1);
  },
  20000,
);

test.each(["klein-4b", "klein-9b"])(
  "editing with %s keeps source and result private and settles once",
  async (imageModel) => {
    const owner = await register(),
      other = await register();
    const fileId = await uploadCaptionImage(owner),
      key = crypto.randomUUID();
    const input = {
      kind: "edit-image",
      fileId,
      text: "SLOW_FIXTURE Keep the boat",
      imageModel,
      editStyle: "watercolor",
    };
    const create = () => api(owner, "ai/tasks", "POST", input, { "Idempotency-Key": key });
    const responses = await Promise.all([create(), create()]);
    expect(responses.map((r) => r.status)).toEqual([202, 202]);
    const [a, b] = await Promise.all(responses.map((r) => r.json()));
    expect(a.id).toBe(b.id);
    const task = await terminal(owner, a.id);
    expect(task.status).toBe("succeeded");
    expect(task.result).toMatch(/^\/api\/files\/[a-f0-9-]+\/download$/);
    const output = await api(owner, task.result.slice(5));
    expect(output.headers.get("content-type")).toBe("image/jpeg");
    expect((await output.arrayBuffer()).byteLength).toBeGreaterThan(100);
    expect((await api(other, task.result.slice(5))).status).toBe(404);
    expect((await api(other, `ai/tasks/${task.id}`)).status).toBe(404);
    expect((await api(owner, `files/${fileId}/download`)).status).toBe(200);
    expect((await (await create()).json()).id).toBe(task.id);
    expect((await balance(owner)).credits).toBe(9);
    const ledger = (await entries(owner)).entries;
    expect(ledger.filter((e: { kind: string }) => e.kind === "reserve")).toHaveLength(1);
    expect(ledger.filter((e: { kind: string }) => e.kind === "commit")).toHaveLength(1);
  },
  20000,
);
test.each(["missing", "unowned", "invalid-output"])(
  "image editing %s refunds without leaking a result file",
  async (mode) => {
    const owner = await register();
    const fileId =
      mode === "missing"
        ? crypto.randomUUID()
        : await uploadCaptionImage(mode === "unowned" ? await register() : owner);
    const key = crypto.randomUUID();
    const input = {
      kind: "edit-image",
      fileId,
      text: mode === "invalid-output" ? "INVALID_FIXTURE" : "Edit image",
    };
    const create = () => api(owner, "ai/tasks", "POST", input, { "Idempotency-Key": key });
    const response = await create();
    expect(response.status).toBe(202);
    expect((await terminal(owner, (await response.json()).id)).status).toBe("failed");
    await create();
    expect((await balance(owner)).credits).toBe(10);
    expect(
      (await entries(owner)).entries.filter((e: { kind: string }) => e.kind === "release"),
    ).toHaveLength(1);
    expect((await (await api(owner, "files")).json()).files).toHaveLength(
      mode === "invalid-output" ? 1 : 0,
    );
  },
  20000,
);
test.each(["schnell", "klein-4b", "klein-9b"])(
  "image generation selects %s and saves a validated result",
  async (imageModel) => {
    const account = await register();
    const response = await api(
      account,
      "ai/tasks",
      "POST",
      { kind: "image", text: "A boat", imageModel },
      { "Idempotency-Key": crypto.randomUUID() },
    );
    expect(response.status).toBe(202);
    const task = await terminal(account, (await response.json()).id);
    expect(task.status).toBe("succeeded");
    expect((await balance(account)).credits).toBe(9);
  },
  20000,
);

test.each(["ceramic", "exa", "linkup"])(
  "saved %s search keeps source links private and settles once",
  async (searchProvider) => {
    const owner = await register(),
      other = await register(),
      key = crypto.randomUUID();
    const input = { kind: "search", text: "Cloudflare Workers", searchProvider };
    const create = () => api(owner, "ai/tasks", "POST", input, { "Idempotency-Key": key });
    const responses = await Promise.all([create(), create()]);
    expect(responses.map((r) => r.status)).toEqual([202, 202]);
    const [a, b] = await Promise.all(responses.map((r) => r.json()));
    expect(a.id).toBe(b.id);
    const task = await terminal(owner, a.id);
    expect(task.status).toBe("succeeded");
    expect(JSON.parse(task.result)).toEqual({
      provider: searchProvider,
      items: [
        {
          url: "https://developers.cloudflare.com/workers/",
          title: "Cloudflare Workers",
          description: "Build and deploy applications on Cloudflare.",
        },
      ],
    });
    expect((await api(other, `ai/tasks/${task.id}`)).status).toBe(404);
    expect((await (await create()).json()).result).toBe(task.result);
    expect((await balance(owner)).credits).toBe(9);
    const ledger = (await entries(owner)).entries;
    expect(ledger.filter((e: { kind: string }) => e.kind === "reserve")).toHaveLength(1);
    expect(ledger.filter((e: { kind: string }) => e.kind === "commit")).toHaveLength(1);
  },
  20000,
);
test.each(["FAIL_FIXTURE", "INVALID_FIXTURE", "PAYMENT_FIXTURE"])(
  "failed search %s releases once without saved links",
  async (text) => {
    const account = await register(),
      key = crypto.randomUUID();
    const create = () =>
      api(account, "ai/tasks", "POST", { kind: "search", text }, { "Idempotency-Key": key });
    const response = await create();
    expect(response.status).toBe(202);
    const task = await terminal(account, (await response.json()).id);
    expect(task.status).toBe("failed");
    if (text === "PAYMENT_FIXTURE") expect(task.error).toBe("search_payment_required");
    expect(task.result).toBeNull();
    await create();
    expect((await balance(account)).credits).toBe(10);
    expect(
      (await entries(account)).entries.filter((e: { kind: string }) => e.kind === "release"),
    ).toHaveLength(1);
  },
  20000,
);
test("empty search saves an explicit no-results response", async () => {
  const account = await register();
  const response = await api(
    account,
    "ai/tasks",
    "POST",
    { kind: "search", text: "EMPTY_FIXTURE" },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(response.status).toBe(202);
  const task = await terminal(account, (await response.json()).id);
  expect(task.status).toBe("succeeded");
  expect(JSON.parse(task.result)).toEqual({ provider: "ceramic", items: [] });
});
test("translation language changes have independent tasks and invalid pairs never reserve", async () => {
  const account = await register(),
    other = await register(),
    key = crypto.randomUUID();
  const input = { kind: "translate", text: "A small boat.", sourceLang: "en", targetLang: "fr" };
  for (const pair of [
    { sourceLang: "en", targetLang: "en" },
    { sourceLang: "auto", targetLang: "xx" },
  ]) {
    expect(
      (
        await api(
          account,
          "ai/tasks",
          "POST",
          { ...input, ...pair },
          { "Idempotency-Key": crypto.randomUUID() },
        )
      ).status,
    ).toBe(400);
  }
  expect((await balance(account)).credits).toBe(10);
  const create = await api(account, "ai/tasks", "POST", input, { "Idempotency-Key": key });
  expect(create.status).toBe(202);
  const { id } = await create.json();
  const task = await terminal(account, id);
  expect(task.status).toBe("succeeded");
  expect(JSON.parse(task.result)).toMatchObject({ version: 1, sourceLang: "en", targetLang: "fr" });
  expect((await api(other, `ai/tasks/${id}`)).status).toBe(404);
  expect(
    (
      await api(
        account,
        "ai/tasks",
        "POST",
        { ...input, targetLang: "de" },
        { "Idempotency-Key": key },
      )
    ).status,
  ).toBe(409);
  expect(
    (await (await api(account, "ai/tasks", "POST", input, { "Idempotency-Key": key })).json()).id,
  ).toBe(id);
  const second = await api(
    account,
    "ai/tasks",
    "POST",
    { ...input, targetLang: "de" },
    { "Idempotency-Key": crypto.randomUUID() },
  );
  expect(second.status).toBe(202);
  expect((await terminal(account, (await second.json()).id)).status).toBe("succeeded");
  expect((await balance(account)).credits).toBe(8);
  expect(
    (await entries(account)).entries.filter((e: { kind: string }) => e.kind === "commit"),
  ).toHaveLength(2);
  const rows = await sql(`SELECT input FROM generation_task WHERE id='${id}'`);
  expect(rows[0].input).toBe("");
}, 20000);

test("a failed database claim recovers the same queued task with one inference and one charge", async () => {
  const account = await register();
  const id = await unpublished(account);
  const postgres = process.env.SEXTANT_TEST_DATABASE === "postgres";
  const log = resolve(process.env.SEXTANT_TEST_RUN!, "worker.log");
  const logOffset = readFileSync(log, "utf8").length;
  const calls = async () =>
    (await fetch("http://127.0.0.1:3402/stats").then((r) => r.json())).calls;
  const before = await calls();
  const snapshot = async () =>
    (
      await sql(`SELECT status,attempts,input,error,
    (SELECT credits FROM entitlement WHERE user_id=t.user_id) AS credits,
    (SELECT count(*) FROM credit_ledger WHERE user_id=t.user_id AND kind='reserve') AS reserves,
    (SELECT count(*) FROM credit_ledger WHERE user_id=t.user_id AND kind='commit') AS commits,
    (SELECT count(*) FROM credit_ledger WHERE user_id=t.user_id AND kind='release') AS releases,
    (SELECT count(*) FROM usage_event WHERE user_id=t.user_id) AS usage
    FROM generation_task t WHERE id='${id}'`)
    )[0];
  await sql(
    postgres
      ? `CREATE FUNCTION test_generation_claim_failure() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id='${id}' AND NEW.status='running' THEN RAISE EXCEPTION 'injected claim failure'; END IF; RETURN NEW; END $$;
       CREATE TRIGGER test_generation_claim_failure BEFORE UPDATE ON generation_task FOR EACH ROW EXECUTE FUNCTION test_generation_claim_failure()`
      : `CREATE TRIGGER test_generation_claim_failure BEFORE UPDATE ON generation_task WHEN NEW.id='${id}' AND NEW.status='running' BEGIN SELECT RAISE(ABORT,'injected claim failure'); END`,
  );
  try {
    await maintenance();
    await expect
      .poll(() => readFileSync(log, "utf8").slice(logOffset), { timeout: 10_000 })
      .toContain('"event":"generation_storage_unavailable"');
    expect(await calls()).toBe(before);
    expect(await snapshot()).toMatchObject({
      status: "queued",
      attempts: 0,
      credits: 9,
      reserves: 1,
      commits: 0,
      releases: 0,
      usage: 0,
    });
  } finally {
    await sql(
      postgres
        ? "DROP TRIGGER test_generation_claim_failure ON generation_task; DROP FUNCTION test_generation_claim_failure()"
        : "DROP TRIGGER test_generation_claim_failure",
    );
  }
  await maintenance();
  expect((await terminal(account, id)).status).toBe("succeeded");
  await maintenance();
  expect(await snapshot()).toMatchObject({
    status: "succeeded",
    attempts: 1,
    input: "",
    error: null,
    credits: 9,
    reserves: 1,
    commits: 1,
    releases: 0,
    usage: 1,
  });
  expect(await calls()).toBe(before + 1);
}, 30000);
