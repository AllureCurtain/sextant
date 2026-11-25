import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { api, origin, register, type Account } from "./helpers";

const png = readFileSync(new URL("../fixtures/caption.png", import.meta.url));
async function upload(account: Account, bytes: Uint8Array = png, type = "image/png") {
  const form = new FormData();
  form.set(
    "file",
    new Blob([new Uint8Array(bytes)], { type }),
    type === "image/png" ? "avatar.png" : "avatar.txt",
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

test("avatar remains private, current and independent of saved session image data", async () => {
  const owner = await register(),
    other = await register();
  const id = await upload(owner);
  expect((await api(owner, "account/avatar", "POST", { fileId: id })).status).toBe(200);
  const avatar = await (await api(owner, "account/avatar")).json();
  expect(avatar.fileId).toBe(id);
  const image = await api(owner, avatar.url.replace("/api/", ""));
  expect(image.status).toBe(200);
  expect(image.headers.get("cache-control")).toContain("no-store");
  expect(image.headers.get("x-content-type-options")).toBe("nosniff");
  expect(Buffer.from(await image.arrayBuffer())).toEqual(png);
  expect((await api(other, avatar.url.replace("/api/", ""))).status).toBe(404);
  expect((await fetch(`${origin}${avatar.url}`)).status).toBe(401);
  const replacement = await upload(owner);
  expect((await api(owner, "account/avatar", "POST", { fileId: replacement })).status).toBe(200);
  expect((await api(owner, avatar.url.replace("/api/", ""))).status).toBe(404);
  expect((await api(owner, "account/avatar", "POST", { fileId: null })).status).toBe(200);
  expect(await (await api(owner, "account/avatar")).json()).toEqual({ fileId: null, url: null });
  expect((await api(owner, `files/${id}/download`)).status).toBe(200);
});

test("avatar mutation rejects foreign, missing, mislabeled and untrusted image writes", async () => {
  const owner = await register(),
    other = await register();
  const foreign = await upload(other);
  const text = await upload(owner, new TextEncoder().encode("not a picture"), "text/plain");
  const forged = await upload(owner, new TextEncoder().encode("not a png"));
  for (const fileId of [foreign, text, forged, crypto.randomUUID()])
    expect((await api(owner, "account/avatar", "POST", { fileId })).status).toBe(400);
  expect(
    (
      await api(
        owner,
        "account/avatar",
        "POST",
        { fileId: null },
        { Origin: "https://other.example" },
      )
    ).status,
  ).toBe(403);
  expect(
    (await api(owner, "account/avatar", "POST", { fileId: null, extra: "a".repeat(2048) })).status,
  ).toBe(413);
  expect(
    (await api(owner, "auth/update-user", "POST", { image: "https://other.example/avatar.png" }))
      .status,
  ).toBe(400);
  expect((await api(owner, "auth/update-user", "POST", { name: "Updated profile" })).status).toBe(
    200,
  );
  expect(
    (
      await fetch(`${origin}/api/auth/sign-up/email`, {
        method: "POST",
        headers: { ...owner.headers, Cookie: "" },
        body: JSON.stringify({
          email: `avatar-${crypto.randomUUID()}@example.test`,
          password: "Avatar-acceptance-2391!",
          name: "Avatar fixture",
          image: "https://other.example/image",
        }),
      })
    ).status,
  ).toBe(400);
});

test("deleting the backing file restores the avatar fallback without serving stale bytes", async () => {
  const owner = await register();
  const id = await upload(owner);
  await api(owner, "account/avatar", "POST", { fileId: id });
  expect((await api(owner, `files/${id}`, "DELETE")).status).toBe(200);
  expect(await (await api(owner, "account/avatar")).json()).toEqual({ fileId: null, url: null });
  expect((await api(owner, `account/avatar/image?fileId=${id}`)).status).toBe(404);
});
