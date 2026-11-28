import { mkdtemp, mkdir, readFile, readdir, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { afterEach, expect, test } from "vitest";
import { prepareIndexNow } from "./prepare-indexnow.mjs";

const key = "0123456789abcdef0123456789abcdef";
const nextKey = "abcdef0123456789abcdef0123456789";
const directories: string[] = [];
async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), "sextant-indexnow-"));
  directories.push(directory);
  return directory;
}
afterEach(async () => {
  await Promise.all(directories.splice(0).map((directory) => rm(directory, { recursive: true })));
});

test("publishes an exact UTF-8 proof and rotates or disables it without stale assets", async () => {
  const directory = await fixture();
  await writeFile(join(directory, "robots.txt"), "User-agent: *\n");
  await prepareIndexNow(directory, key);
  expect(await readFile(join(directory, `indexnow-${key}.txt`), "utf8")).toBe(key);
  await prepareIndexNow(directory, nextKey);
  expect(await readdir(directory)).toEqual([`indexnow-${nextKey}.txt`, "robots.txt"]);
  await prepareIndexNow(directory);
  expect(await readdir(directory)).toEqual(["robots.txt"]);
});

test("unset configuration publishes no proof", async () => {
  const directory = await fixture();
  expect(await prepareIndexNow(directory)).toEqual({ enabled: false });
  expect(await readdir(directory)).toEqual([]);
});

test.each(["../escape", "a".repeat(31), "A".repeat(32), `${key}\n`, " "])(
  "rejects invalid keys before changing existing output: %j",
  async (invalid) => {
    const directory = await fixture();
    await prepareIndexNow(directory, key);
    await expect(prepareIndexNow(directory, invalid)).rejects.toThrow("INDEXNOW_KEY");
    expect(await readFile(join(directory, `indexnow-${key}.txt`), "utf8")).toBe(key);
  },
);

test("preserves unrelated assets and rejects collisions", async () => {
  const directory = await fixture();
  const collision = join(directory, `indexnow-${key}.txt`);
  await writeFile(collision, "An unrelated asset");
  await mkdir(join(directory, `indexnow-${nextKey}.txt`));
  await expect(prepareIndexNow(directory, key)).rejects.toThrow();
  expect(await readFile(collision, "utf8")).toBe("An unrelated asset");
  expect((await readdir(directory)).length).toBe(2);
});

test("does not follow a proof symlink", async () => {
  const directory = await fixture();
  const target = join(directory, "other.txt");
  await writeFile(target, key);
  await symlink(target, join(directory, `indexnow-${key}.txt`));
  await expect(prepareIndexNow(directory, key)).rejects.toThrow();
  expect(await readFile(target, "utf8")).toBe(key);
});

test("fails without a build and keeps CLI failures free of the configured key", async () => {
  await expect(prepareIndexNow(join(await fixture(), "missing"), key)).rejects.toThrow();
  const result = spawnSync(process.execPath, ["scripts/prepare-indexnow.mjs", "../other"], {
    encoding: "utf8",
    env: { ...process.env, INDEXNOW_KEY: key },
  });
  expect(result.status).toBe(1);
  expect(result.stdout + result.stderr).not.toContain(key);
});
