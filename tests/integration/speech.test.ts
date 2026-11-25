import { expect, test } from "vitest";
import { api, balance, entries, register, type Account } from "./helpers";
async function terminal(account: Account, id: string) {
  for (let n = 0; n < 40; n++) {
    const response = await api(account, `ai/tasks/${id}`);
    if (response.status === 429) {
      await new Promise((r) => setTimeout(r, 250));
      continue;
    }
    const task = await response.json();
    if (["succeeded", "failed"].includes(task.status)) return task;
    await new Promise((r) => setTimeout(r, 250));
  }
  throw new Error("Speech did not settle");
}
test("speech saves a private playable file and charges once across retries", async () => {
  const owner = await register(),
    other = await register(),
    key = crypto.randomUUID();
  const create = () =>
    api(
      owner,
      "ai/tasks",
      "POST",
      { kind: "speech", text: "A short speech fixture", voice: "asteria" },
      { "Idempotency-Key": key },
    );
  const created = await create();
  expect(created.status).toBe(202);
  const task = await terminal(owner, (await created.json()).id);
  expect(task.status).toBe("succeeded");
  expect((await (await create()).json()).id).toBe(task.id);
  const audio = await api(owner, task.result.replace("/api/", ""));
  expect(audio.status).toBe(200);
  expect(audio.headers.get("content-type")).toBe("audio/mpeg");
  expect((await audio.arrayBuffer()).byteLength).toBeGreaterThan(100);
  expect((await api(other, task.result.replace("/api/", ""))).status).toBe(404);
  expect((await api(other, `ai/tasks/${task.id}`)).status).toBe(404);
  expect((await balance(owner)).credits).toBe(9);
  expect(
    (await entries(owner)).entries.filter((e: { kind: string }) => e.kind === "commit"),
  ).toHaveLength(1);
}, 20000);
test("invalid audio releases the credit without leaving a file", async () => {
  const owner = await register(),
    key = crypto.randomUUID();
  const create = () =>
    api(
      owner,
      "ai/tasks",
      "POST",
      { kind: "speech", text: "INVALID_FIXTURE audio", voice: "luna" },
      { "Idempotency-Key": key },
    );
  const task = await terminal(owner, (await (await create()).json()).id);
  expect(task.status).toBe("failed");
  expect(task.result).toBeNull();
  await create();
  expect((await balance(owner)).credits).toBe(10);
  expect((await (await api(owner, "files")).json()).files).toEqual([]);
  expect(
    (await entries(owner)).entries.filter((e: { kind: string }) => e.kind === "release"),
  ).toHaveLength(1);
}, 20000);
