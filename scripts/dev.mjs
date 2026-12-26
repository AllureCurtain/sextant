#!/usr/bin/env node
import { spawn } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { pnpmCommand } from "./pnpm-command.mjs";

export const DEV_TARGETS = {
  saas: {
    name: "saas",
    prefix: "[saas]",
    script: "dev:saas",
    url: "http://localhost:3000",
    label: "SaaS app",
  },
  content: {
    name: "content",
    prefix: "[content]",
    script: "dev:content",
    url: "http://localhost:4321",
    label: "Content site",
  },
};

export function parseDevArgs(argv = []) {
  const { values } = parseArgs({
    args: argv,
    strict: true,
    options: {
      "saas-only": { type: "boolean", default: false },
      "content-only": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (values["saas-only"] && values["content-only"]) {
    throw new Error("Cannot combine --saas-only and --content-only.");
  }

  const targets = values["saas-only"]
    ? ["saas"]
    : values["content-only"]
      ? ["content"]
      : ["saas", "content"];

  return {
    help: values.help,
    targets,
  };
}

export function formatHelp() {
  return [
    "Usage: pnpm dev [options]",
    "",
    "Starts both the SaaS app and Content site dev servers concurrently.",
    "",
    "Options:",
    "  --saas-only     Start only the SaaS app (http://localhost:3000)",
    "  --content-only  Start only the Content site (http://localhost:4321)",
    "  -h, --help      Show this help message",
  ].join("\n");
}

export function formatStartupHeader(targets) {
  const lines = ["Starting local dev servers:"];
  for (const key of targets) {
    const target = DEV_TARGETS[key];
    if (target) {
      lines.push(`  ${target.prefix.padEnd(10)} ${target.label.padEnd(14)} ${target.url}`);
    }
  }
  lines.push("Press Ctrl+C to stop.");
  return lines.join("\n");
}

export function prefixLines(chunk, prefix, remainder = "") {
  const text = remainder + chunk;
  const lines = text.split(/\r?\n/);
  const nextRemainder = lines.pop() ?? "";
  const output = lines.map((line) => `${prefix} ${line}\n`).join("");
  return { output, remainder: nextRemainder };
}

export function flushRemainder(remainder, prefix) {
  return remainder.length > 0 ? `${prefix} ${remainder}\n` : "";
}

export function runDev(argv = process.argv.slice(2), deps = {}) {
  const {
    spawnImpl = spawn,
    stdout = process.stdout,
    stderr = process.stderr,
    cwd = resolve(fileURLToPath(new URL("..", import.meta.url))),
    env = process.env,
    registerSignal = (signal, handler) => process.on(signal, handler),
    unregisterSignal = (signal, handler) => process.off(signal, handler),
  } = deps;

  let parsed;
  try {
    parsed = parseDevArgs(argv);
  } catch (error) {
    stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
    return Promise.resolve(1);
  }

  if (parsed.help) {
    stdout.write(`${formatHelp()}\n`);
    return Promise.resolve(0);
  }

  stdout.write(`${formatStartupHeader(parsed.targets)}\n\n`);

  return new Promise((resolveExit) => {
    const children = [];
    let shuttingDown = false;
    let exitCode = 0;
    let remaining = parsed.targets.length;

    const terminateAll = (signal) => {
      if (shuttingDown) return;
      shuttingDown = true;
      for (const child of children) {
        if (child.exitCode === null && child.signalCode === null) {
          try {
            child.kill(signal);
          } catch {
            // Child already exited.
          }
        }
      }
    };

    const onSigInt = () => terminateAll("SIGINT");
    const onSigTerm = () => terminateAll("SIGTERM");
    registerSignal("SIGINT", onSigInt);
    registerSignal("SIGTERM", onSigTerm);

    const finishIfDone = () => {
      remaining -= 1;
      if (remaining > 0) return;
      unregisterSignal("SIGINT", onSigInt);
      unregisterSignal("SIGTERM", onSigTerm);
      resolveExit(exitCode);
    };

    for (const key of parsed.targets) {
      const target = DEV_TARGETS[key];
      const invocation = pnpmCommand(["run", target.script]);
      const child = spawnImpl(invocation.executable, invocation.args, {
        cwd,
        env,
        stdio: ["ignore", "pipe", "pipe"],
      });
      children.push(child);

      let outRemainder = "";
      let errRemainder = "";

      child.stdout?.setEncoding?.("utf8");
      child.stdout?.on("data", (chunk) => {
        const res = prefixLines(String(chunk), target.prefix, outRemainder);
        outRemainder = res.remainder;
        if (res.output) stdout.write(res.output);
      });
      child.stdout?.on("end", () => {
        const tail = flushRemainder(outRemainder, target.prefix);
        outRemainder = "";
        if (tail) stdout.write(tail);
      });

      child.stderr?.setEncoding?.("utf8");
      child.stderr?.on("data", (chunk) => {
        const res = prefixLines(String(chunk), target.prefix, errRemainder);
        errRemainder = res.remainder;
        if (res.output) stderr.write(res.output);
      });
      child.stderr?.on("end", () => {
        const tail = flushRemainder(errRemainder, target.prefix);
        errRemainder = "";
        if (tail) stderr.write(tail);
      });

      child.on("error", (error) => {
        stderr.write(`${target.prefix} Failed to start: ${error.message}\n`);
        if (exitCode === 0) exitCode = 1;
        terminateAll("SIGTERM");
        finishIfDone();
      });

      child.on("close", (code, signal) => {
        if (!shuttingDown && code && code !== 0) {
          if (exitCode === 0) exitCode = code;
          terminateAll("SIGTERM");
        } else if (!shuttingDown && signal) {
          if (exitCode === 0) exitCode = 1;
          terminateAll("SIGTERM");
        }
        finishIfDone();
      });
    }
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await runDev(process.argv.slice(2));
}
