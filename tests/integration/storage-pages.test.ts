import { expect, test } from "vitest";
import { api, origin, register, sql } from "./helpers";

test("private folders and stable file pages retain ownership and tolerate deleted cursors", async () => {
  const account = await register(),
    other = await register();
  const ids: string[] = [];
  for (let i = 0; i < 4; i++) {
    const form = new FormData();
    form.set("file", new Blob([`file ${i}`], { type: "text/plain" }), `file-${i}.txt`);
    form.set("folder", i % 2 ? "product/images" : "documents");
    const response = await fetch(`${origin}/api/files/upload`, {
      method: "POST",
      headers: { Cookie: account.headers.Cookie, Origin: origin },
      body: form,
    });
    expect(response.status).toBe(201);
    ids.push((await response.json()).id);
  }
  const createdAt =
    process.env.SEXTANT_TEST_DATABASE === "postgres" ? "'2023-11-14T22:13:20Z'" : "1700000000000";
  await sql(`UPDATE user_file SET created_at=${createdAt} WHERE user_id='${account.userId}'`);
  const first = await (await api(account, "files?limit=2")).json();
  expect(first.files).toHaveLength(2);
  expect(first.nextCursor).toBeTruthy();
  expect(first.files.map((f: { id: string }) => f.id)).toEqual(
    [...ids].sort().reverse().slice(0, 2),
  );
  expect(
    first.files.every((f: { folder: string }) =>
      ["documents", "product/images"].includes(f.folder),
    ),
  ).toBe(true);
  const key = (await sql(`SELECT key FROM user_file WHERE id='${ids[0]}'`))[0].key;
  expect(key).toBe(`files/v1/${account.userId}/documents/${ids[0]}`);
  expect((await api(other, `files/${ids[0]}/download`)).status).toBe(404);
  expect(
    (await (await api(other, `files?cursor=${encodeURIComponent(first.nextCursor)}`)).json()).files,
  ).toEqual([]);
  expect((await api(account, `files/${first.files[1].id}`, "DELETE")).status).toBe(200);
  const next = await (
    await api(account, `files?limit=2&cursor=${encodeURIComponent(first.nextCursor)}`)
  ).json();
  expect(next.files.map((f: { id: string }) => f.id)).toEqual([...ids].sort().reverse().slice(2));
  expect(next.nextCursor).toBeNull();
  expect((await api(account, "files?limit=51")).status).toBe(400);
  expect((await api(account, "files?cursor=invalid")).status).toBe(400);
  const form = new FormData();
  form.set("file", new Blob(["x"]), "a.txt");
  form.set("folder", "../other");
  expect(
    (
      await fetch(`${origin}/api/files/upload`, {
        method: "POST",
        headers: { Cookie: account.headers.Cookie },
        body: form,
      })
    ).status,
  ).toBe(400);
});
