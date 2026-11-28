import { readdir, readFile, unlink, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const proofName = /^indexnow-[a-f0-9]{32}\.txt$/;

/** Publish only the ownership proof. Notifications remain a separate operator action. */
export async function prepareIndexNow(directory, key = "") {
  if (key !== "" && !/^[a-f0-9]{32}$/.test(key)) {
    throw new Error("INDEXNOW_KEY must be empty or exactly 32 lowercase hexadecimal characters.");
  }
  const entries = await readdir(directory, { withFileTypes: true });
  // Never remove unrelated assets, directories, links or files with different contents.
  for (const entry of entries) {
    if (!entry.isFile() || !proofName.test(entry.name)) continue;
    const path = resolve(directory, entry.name);
    const previousKey = entry.name.slice(9, -4);
    if ((await readFile(path, "utf8")) === previousKey) await unlink(path);
  }
  if (!key) return { enabled: false };
  // wx prevents replacing an unrelated asset or following an existing symlink.
  await writeFile(resolve(directory, `indexnow-${key}.txt`), key, { flag: "wx" });
  return { enabled: true };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const app = process.argv[2];
    if (!["content", "saas"].includes(app) || process.argv.length !== 3) {
      throw new Error("Usage: pnpm indexnow:prepare <content|saas> (after building that app).");
    }
    const directory = fileURLToPath(new URL(`../apps/${app}/dist/client/`, import.meta.url));
    const result = await prepareIndexNow(directory, process.env.INDEXNOW_KEY ?? "");
    console.log(`IndexNow ownership proof: ${result.enabled ? "prepared" : "disabled"}.`);
  } catch {
    // File-system errors can include a proof path/key. Keep diagnostics credential-free.
    console.error(
      "IndexNow proof preparation failed. Check the app, build output and INDEXNOW_KEY.",
    );
    process.exitCode = 1;
  }
}
