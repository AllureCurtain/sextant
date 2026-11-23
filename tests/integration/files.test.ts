import { expect, test } from "vitest";
import { api, origin, register, sql, type Account } from "./helpers";

async function upload(account: Account, bytes = 1) {
  const form = new FormData();
  form.set(
    "file",
    new Blob([new Uint8Array(bytes)], { type: "application/octet-stream" }),
    "fixture.bin",
  );
  const { "Content-Type": _type, ...headers } = account.headers;
  return fetch(`${origin}/api/files/upload`, { method: "POST", headers, body: form });
}

test("concurrent uploads reserve the last file slots atomically and deletion releases quota", async () => {
  const account = await register();
  const responses = await Promise.all(Array.from({ length: 8 }, () => upload(account)));
  expect(responses.filter((r) => r.status === 201)).toHaveLength(5);
  expect(responses.filter((r) => r.status === 409)).toHaveLength(3);
  const files = await api(account, "files").then((r) => r.json());
  expect(files.files).toHaveLength(5);
  const other = await register();
  expect((await api(other, `files/${files.files[0].id}`, "DELETE")).status).toBe(404);
  expect((await api(account, `files/${files.files[0].id}`, "DELETE")).status).toBe(200);
  expect((await upload(account)).status).toBe(201);
});
test("byte reservations enforce an exact boundary and unfinished files stay private", async () => {
  const account = await register();
  const id = crypto.randomUUID();
  await sql(`INSERT INTO user_file (id,user_id,name,key,content_type,size_bytes,status,updated_at)
    VALUES ('${id}','${account.userId}','reserved.bin','files/v1/${account.userId}/${id}','application/octet-stream',104857599,'uploading',${Date.now()})`);
  expect((await upload(account, 2)).status).toBe(409);
  expect((await upload(account, 1)).status).toBe(201);
  expect((await api(account, `files/${id}/download`)).status).toBe(404);
  expect((await api(account, "files").then((r) => r.json())).files).toHaveLength(1);
  expect((await api(account, "admin/storage/cleanup", "POST", {})).status).toBe(403);
});
test("a database failure after object creation leaves no visible file or leaked reservation", async () => {
  const account = await register();
  const pg = process.env.SEXTANT_TEST_DATABASE === "postgres";
  await sql(
    pg
      ? `CREATE FUNCTION fail_file_ready_fn() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.user_id='${account.userId}' AND NEW.status='ready' THEN RAISE EXCEPTION 'fixture'; END IF; RETURN NEW; END $$; CREATE TRIGGER fail_file_ready BEFORE UPDATE ON user_file FOR EACH ROW EXECUTE FUNCTION fail_file_ready_fn()`
      : `CREATE TRIGGER fail_file_ready BEFORE UPDATE OF status ON user_file WHEN NEW.user_id='${account.userId}' AND NEW.status='ready' BEGIN SELECT RAISE(ABORT,'fixture'); END`,
  );
  try {
    expect((await upload(account)).status).toBe(503);
    const rows = await sql(`SELECT COUNT(*) AS n FROM user_file WHERE user_id='${account.userId}'`);
    expect(rows[0].n).toBe(0);
    expect((await api(account, "files").then((r) => r.json())).files).toHaveLength(0);
  } finally {
    await sql(
      pg
        ? "DROP TRIGGER fail_file_ready ON user_file; DROP FUNCTION fail_file_ready_fn()"
        : "DROP TRIGGER fail_file_ready",
    );
  }
  expect((await upload(account)).status).toBe(201);
});
