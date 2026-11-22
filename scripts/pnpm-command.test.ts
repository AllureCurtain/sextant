import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "vitest";
import { pnpmCommand } from "./pnpm-command.mjs";

test("a native pnpm entry is executable directly instead of being parsed as JavaScript", () => {
  const command = pnpmCommand(["-e", "process.stdout.write('native-entry')"], {
    entry: process.execPath,
  });
  expect(execFileSync(command.executable, command.args, { encoding: "utf8" })).toBe("native-entry");
});

test("a JavaScript pnpm entry runs with Node and preserves arguments containing spaces", () => {
  const directory = mkdtempSync(join(tmpdir(), "sextant pnpm "));
  try {
    const entry = join(directory, "pnpm.cjs");
    writeFileSync(entry, "process.stdout.write(process.argv[2]);\n");
    const command = pnpmCommand(["argument with spaces"], { entry, platform: "win32" });
    expect(execFileSync(command.executable, command.args, { encoding: "utf8" })).toBe(
      "argument with spaces",
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("Windows command shims are rejected without invoking a shell", () => {
  expect(() => pnpmCommand([], { entry: "C:\\tools\\pnpm.cmd", platform: "win32" })).toThrow(
    "JavaScript entry or native executable",
  );
});
