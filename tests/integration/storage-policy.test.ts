import { expect, test } from "vitest";
import { api, origin, register } from "./helpers";

test.skipIf(!process.env.SEXTANT_STORAGE_POLICY)(
  "configured limits are enforced by the Worker before storage reservation",
  async () => {
    const account = await register();
    const send = async (name: string, contents: string) => {
      const form = new FormData();
      form.set("file", new Blob([contents], { type: "text/plain" }), name);
      return fetch(`${origin}/api/files/upload`, {
        method: "POST",
        headers: { Cookie: account.headers.Cookie },
        body: form,
      });
    };
    expect((await send("invalid.exe", "hello")).status).toBe(400);
    expect((await send("too-big.txt", "x".repeat(17))).status).toBe(413);
    expect((await (await api(account, "files")).json()).files).toEqual([]);
    expect((await send("valid.TXT", "x".repeat(16))).status).toBe(201);
    const page = await (await api(account, "files")).json();
    expect(page.policy).toEqual({ maxBytes: 16, extensions: ["txt", "png"] });
    expect(page.files).toHaveLength(1);
  },
);
