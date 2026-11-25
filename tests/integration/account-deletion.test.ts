import { expect, test } from "vitest";
import { api, checkout, emit, origin, provider, register, sql, type Account } from "./helpers";

const remove = (account: Account, body: unknown = { confirmation: "DELETE" }) =>
  api(account, "account/delete", "POST", body);
async function upload(account: Account) {
  const form = new FormData();
  form.set("file", new Blob(["Account-owned bytes"]), "private.txt");
  const { "Content-Type": _type, ...headers } = account.headers;
  const response = await fetch(`${origin}/api/files/upload`, {
    method: "POST",
    headers,
    body: form,
  });
  expect(response.status).toBe(201);
  return response.json();
}

test("deletion removes owned files and credentials, keeps financial rows, and rejects old sessions", async () => {
  const owner = await register(),
    other = await register();
  const file = await upload(owner);
  const order = await checkout(owner);
  await provider(`complete/${order.sessionId}`, { deliver: false });
  await emit("checkout.session.completed", order.sessionId);
  expect(
    (await api(other, "account/delete", "POST", { confirmation: "DELETE", userId: owner.userId }))
      .status,
  ).toBe(400);
  expect(
    (await remove(owner, { confirmation: "DELETE", password: "Incorrect-password" })).status,
  ).toBe(400);
  expect((await remove(owner)).status).toBe(200);
  expect((await api(owner, "entitlement")).status).toBe(401);
  expect((await api(owner, `files/${file.id}/download`)).status).toBe(401);
  expect((await api(other, `files/${file.id}/download`)).status).toBe(404);
  expect((await sql(`SELECT count(*) AS n FROM "user" WHERE id='${owner.userId}'`))[0].n).toBe(0);
  expect(
    (await sql(`SELECT count(*) AS n FROM session WHERE user_id='${owner.userId}'`))[0].n,
  ).toBe(0);
  expect(
    (await sql(`SELECT count(*) AS n FROM account WHERE user_id='${owner.userId}'`))[0].n,
  ).toBe(0);
  expect(
    (await sql(`SELECT count(*) AS n FROM user_file WHERE user_id='${owner.userId}'`))[0].n,
  ).toBe(0);
  expect(
    (await sql(`SELECT user_id,status FROM billing_order WHERE id='${order.orderId}'`))[0],
  ).toMatchObject({ user_id: null, status: "paid" });
  expect(
    (await sql(`SELECT user_id FROM credit_ledger WHERE id='signup:${owner.userId}'`))[0].user_id,
  ).toBeNull();
});

test("deletion requires intent, same origin and a password or recent session", async () => {
  const owner = await register();
  expect((await remove(owner, {})).status).toBe(400);
  expect(
    (
      await api(
        owner,
        "account/delete",
        "POST",
        { confirmation: "DELETE" },
        { Origin: "https://untrusted.example" },
      )
    ).status,
  ).toBe(403);
  const old = Date.now() - 600_000;
  await sql(
    `UPDATE session SET created_at=${process.env.SEXTANT_TEST_DATABASE === "postgres" ? `to_timestamp(${old}/1000.0)` : old} WHERE user_id='${owner.userId}'`,
  );
  expect((await remove(owner)).status).toBe(403);
  expect(
    (await remove(owner, { confirmation: "DELETE", password: "Acceptance-password-7381!" })).status,
  ).toBe(200);
});

test("active billing, pending checkout and administrator accounts cannot be deleted", async () => {
  const pending = await register();
  await checkout(pending);
  expect((await remove(pending)).status).toBe(409);
  const subscriber = await register();
  const order = await checkout(subscriber, "pro");
  await provider(`complete/${order.sessionId}`, { deliver: false });
  await emit("checkout.session.completed", order.sessionId);
  expect((await remove(subscriber)).status).toBe(409);
  const admin = await register();
  await sql(`UPDATE "user" SET role='admin' WHERE id='${admin.userId}'`);
  expect((await remove(admin)).status).toBe(409);
  expect(
    (await api(admin, "auth/admin/remove-user", "POST", { userId: pending.userId })).status,
  ).toBe(403);
  expect(
    (await sql(`SELECT deletion_started_at FROM "user" WHERE id='${pending.userId}'`))[0]
      .deletion_started_at,
  ).toBeNull();
});

test("cleanup interruption remains retryable and fences new file, checkout and generation reservations", async () => {
  const owner = await register();
  const file = await upload(owner);
  const pg = process.env.SEXTANT_TEST_DATABASE === "postgres";
  await sql(
    pg
      ? `CREATE FUNCTION fail_account_file_delete_fn() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF OLD.user_id='${owner.userId}' THEN RAISE EXCEPTION 'fixture'; END IF; RETURN OLD; END $$; CREATE TRIGGER fail_account_file_delete BEFORE DELETE ON user_file FOR EACH ROW EXECUTE FUNCTION fail_account_file_delete_fn()`
      : `CREATE TRIGGER fail_account_file_delete BEFORE DELETE ON user_file WHEN OLD.user_id='${owner.userId}' BEGIN SELECT RAISE(ABORT,'fixture'); END`,
  );
  try {
    expect((await remove(owner)).status).toBe(503);
    expect(
      (await sql(`SELECT deletion_started_at FROM "user" WHERE id='${owner.userId}'`))[0]
        .deletion_started_at,
    ).not.toBeNull();
    expect(
      (
        await api(
          owner,
          "ai/tasks",
          "POST",
          { kind: "summarize", text: "private" },
          { "Idempotency-Key": crypto.randomUUID() },
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await api(
          owner,
          "checkout",
          "POST",
          { productCode: "credit-pack" },
          { "Idempotency-Key": crypto.randomUUID() },
        )
      ).status,
    ).toBe(401);
    // A request authenticated before the marker must also be fenced at insertion.
    await expect(
      sql(
        `INSERT INTO user_file (id,user_id,name,key,content_type,size_bytes,status,updated_at) VALUES ('late-${file.id}','${owner.userId}','late','late','text/plain',1,'uploading',${Date.now()})`,
      ),
    ).rejects.toThrow();
  } finally {
    await sql(
      pg
        ? "DROP TRIGGER fail_account_file_delete ON user_file; DROP FUNCTION fail_account_file_delete_fn()"
        : "DROP TRIGGER fail_account_file_delete",
    );
  }
  expect((await remove(owner)).status).toBe(200);
});

test("pending generation and credit debt block deletion before any cleanup starts", async () => {
  const owner = await register();
  const taskId = crypto.randomUUID();
  const now = Date.now();
  await sql(
    `INSERT INTO generation_task (id,user_id,request_key,input_hash,kind,model,input,status,cost,attempts,created_at,updated_at,expires_at,lease_until)
     VALUES ('${taskId}','${owner.userId}','${crypto.randomUUID()}','fixture','summarize','fixture','fixture','queued',1,0,${now},${now},${now + 900000},0)`,
  );
  expect((await remove(owner)).status).toBe(409);
  expect((await api(owner, "entitlement")).status).toBe(200);
  await sql(
    `UPDATE generation_task SET status='failed',error='fixture',updated_at=${now + 1} WHERE id='${taskId}'`,
  );
  expect((await (await api(owner, "entitlement")).json()).credits).toBe(10);
  await sql(`UPDATE entitlement SET credit_debt=1 WHERE user_id='${owner.userId}'`);
  expect((await remove(owner)).status).toBe(409);
  await sql(`UPDATE entitlement SET credit_debt=0 WHERE user_id='${owner.userId}'`);
  expect((await remove(owner)).status).toBe(200);
});
