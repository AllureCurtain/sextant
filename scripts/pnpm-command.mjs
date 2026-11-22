/** Invoke JavaScript pnpm entries with Node, and native entries directly. */
export function pnpmCommand(args, options = {}) {
  const platform = options.platform ?? process.platform;
  const entry = options.entry ?? process.env.npm_execpath;
  if (entry) {
    if (/\.[cm]?js$/i.test(entry)) return { executable: process.execPath, args: [entry, ...args] };
    if (platform !== "win32" || !/\.(?:cmd|bat)$/i.test(entry)) return { executable: entry, args };
  }
  if (platform === "win32")
    throw new Error("Run this command through pnpm with a JavaScript entry or native executable");
  return { executable: "pnpm", args };
}
