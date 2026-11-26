import { expect, test } from "vitest";
import { api, balance, origin, register, sql, type Account } from "./helpers";

async function plan(account: Account, status: string, name = "pro") {
  await balance(account);
  await sql(
    `UPDATE entitlement SET plan='${name}',status='${status}' WHERE user_id='${account.userId}'`,
  );
}
const create = (account: Account) => api(account, "keys", "POST", { name: "Quota acceptance" });
async function upload(account: Account, size = 1) {
  const data = new FormData();
  data.set("file", new Blob([new Uint8Array(size)]), "quota.bin");
  const { "Content-Type": _type, ...headers } = account.headers;
  return fetch(`${origin}/api/files/upload`, { method: "POST", headers, body: data });
}

test("concurrent key allocation respects free and paid limits, revocation and downgrade", async () => {
  const owner = await register();
  const free = await Promise.all(Array.from({ length: 3 }, () => create(owner)));
  expect(free.filter((r) => r.status === 201)).toHaveLength(2);
  expect(free.filter((r) => r.status === 409)).toHaveLength(1);
  const key = await free.find((r) => r.status === 201)!.json();
  expect((await api(owner, `keys/${key.id}`, "DELETE")).ok).toBe(true);
  expect((await create(owner)).status).toBe(201);
  await plan(owner, "trialing");
  const paid = await Promise.all(Array.from({ length: 9 }, () => create(owner)));
  expect(paid.filter((r) => r.status === 201)).toHaveLength(8);
  expect(paid.filter((r) => r.status === 409)).toHaveLength(1);
  for (const status of ["past_due", "canceled"]) {
    await plan(owner, status);
    expect((await balance(owner)).limits.apiKeys).toBe(2);
    expect((await create(owner)).status).toBe(409);
  }
  const keys = (await api(owner, "keys").then((r) => r.json())).keys;
  expect(keys.filter((k: { revokedAt: number | null }) => !k.revokedAt)).toHaveLength(10);
  // A downgrade preserves existing keys, including their explicit revocation path.
  const active = keys.find((k: { revokedAt: number | null }) => !k.revokedAt);
  expect((await api(owner, `keys/${active.id}`, "DELETE")).ok).toBe(true);
  expect((await create(owner)).status).toBe(409);
});

test("storage selects the current plan, preserves downgraded data and applies deployment caps", async () => {
  const owner = await register();
  await plan(owner, "active");
  const id = crypto.randomUUID();
  await sql(`INSERT INTO user_file (id,user_id,name,key,content_type,size_bytes,status,updated_at)
    VALUES ('${id}','${owner.userId}','reserved.bin','files/v1/${owner.userId}/${id}','application/octet-stream',104857600,'uploading',${Date.now()})`);
  expect((await upload(owner)).status).toBe(201);
  // The harness caps file count at five, but permits the full paid byte entitlement.
  expect((await balance(owner)).limits).toMatchObject({
    storageBytes: 10737418240,
    storageFiles: 5,
  });
  await plan(owner, "past_due");
  expect((await upload(owner)).status).toBe(409);
  expect((await api(owner, "files").then((r) => r.json())).files).toHaveLength(1);
  await plan(owner, "trialing");
  await sql(`UPDATE user_file SET size_bytes=10737418238 WHERE id='${id}'`);
  expect((await upload(owner)).status).toBe(201);
  expect((await upload(owner)).status).toBe(409);
  await plan(owner, "active", "unknown");
  expect((await upload(owner)).status).toBe(409);
  expect((await api(owner, `files/${id}`, "DELETE")).ok).toBe(true);
  expect((await upload(owner)).status).toBe(201);
});
