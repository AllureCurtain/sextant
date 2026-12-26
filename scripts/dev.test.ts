import { EventEmitter } from "node:events";
import { describe, expect, test, vi } from "vitest";
import {
  DEV_TARGETS,
  flushRemainder,
  formatHelp,
  formatStartupHeader,
  parseDevArgs,
  prefixLines,
  runDev,
} from "./dev.mjs";

function createCapture() {
  let text = "";
  return {
    stream: {
      write(chunk: string) {
        text += chunk;
        return true;
      },
    },
    get text() {
      return text;
    },
  };
}

function createFakeChild() {
  const child = new EventEmitter() as EventEmitter & {
    stdout: EventEmitter & { setEncoding: ReturnType<typeof vi.fn> };
    stderr: EventEmitter & { setEncoding: ReturnType<typeof vi.fn> };
    exitCode: number | null;
    signalCode: NodeJS.Signals | null;
    kill: ReturnType<typeof vi.fn>;
  };
  child.stdout = Object.assign(new EventEmitter(), { setEncoding: vi.fn() });
  child.stderr = Object.assign(new EventEmitter(), { setEncoding: vi.fn() });
  child.exitCode = null;
  child.signalCode = null;
  child.kill = vi.fn((signal: NodeJS.Signals) => {
    child.signalCode = signal;
    child.emit("close", null, signal);
    return true;
  });
  return child;
}

describe("parseDevArgs", () => {
  test("defaults to starting both saas and content targets", () => {
    expect(parseDevArgs([])).toEqual({ help: false, targets: ["saas", "content"] });
  });

  test("supports --saas-only, --content-only, and --help", () => {
    expect(parseDevArgs(["--saas-only"])).toEqual({ help: false, targets: ["saas"] });
    expect(parseDevArgs(["--content-only"])).toEqual({ help: false, targets: ["content"] });
    expect(parseDevArgs(["--help"])).toEqual({ help: true, targets: ["saas", "content"] });
    expect(parseDevArgs(["-h"])).toEqual({ help: true, targets: ["saas", "content"] });
  });

  test("rejects conflicting or unknown flags", () => {
    expect(() => parseDevArgs(["--saas-only", "--content-only"])).toThrow(/Cannot combine/);
    expect(() => parseDevArgs(["--unknown"])).toThrow();
  });
});

describe("prefixLines and formatting helpers", () => {
  test("prefixes complete lines and carries partial trailing chunks", () => {
    const first = prefixLines("ready on :3000\nlistening", "[saas]");
    expect(first).toEqual({ output: "[saas] ready on :3000\n", remainder: "listening" });

    const second = prefixLines(" now\r\nsecond line\n", "[saas]", first.remainder);
    expect(second).toEqual({
      output: "[saas] listening now\n[saas] second line\n",
      remainder: "",
    });

    expect(flushRemainder("trailing", "[content]")).toBe("[content] trailing\n");
    expect(flushRemainder("", "[content]")).toBe("");
  });

  test("startup header displays both localhost URLs and help lists options", () => {
    const header = formatStartupHeader(["saas", "content"]);
    expect(header).toContain(DEV_TARGETS.saas.url);
    expect(header).toContain(DEV_TARGETS.content.url);
    expect(header).toContain("[saas]");
    expect(header).toContain("[content]");

    const help = formatHelp();
    expect(help).toContain("--saas-only");
    expect(help).toContain("--content-only");
    expect(help).toContain("--help");
  });
});

describe("runDev lifecycle", () => {
  test("prints help and exits 0 without spawning processes", async () => {
    const out = createCapture();
    const err = createCapture();
    const spawnImpl = vi.fn();

    const code = await runDev(["--help"], {
      spawnImpl,
      stdout: out.stream,
      stderr: err.stream,
    });

    expect(code).toBe(0);
    expect(out.text).toContain("Usage: pnpm dev");
    expect(err.text).toBe("");
    expect(spawnImpl).not.toHaveBeenCalled();
  });

  test("returns exit code 1 on invalid flags without spawning processes", async () => {
    const out = createCapture();
    const err = createCapture();
    const spawnImpl = vi.fn();

    const code = await runDev(["--saas-only", "--content-only"], {
      spawnImpl,
      stdout: out.stream,
      stderr: err.stream,
    });

    expect(code).toBe(1);
    expect(err.text).toContain("Cannot combine");
    expect(spawnImpl).not.toHaveBeenCalled();
  });

  test("prefixes stdout/stderr streams and forwards SIGINT cleanly", async () => {
    const out = createCapture();
    const err = createCapture();
    const children = [createFakeChild(), createFakeChild()];
    let spawnIndex = 0;
    const handlers = new Map<string, () => void>();

    const promise = runDev([], {
      spawnImpl: vi.fn(() => children[spawnIndex++]),
      stdout: out.stream,
      stderr: err.stream,
      registerSignal: (signal: string, handler: () => void) => handlers.set(signal, handler),
      unregisterSignal: (signal: string) => handlers.delete(signal),
    });

    children[0].stdout.emit("data", "ready at http://localhost:3000\n");
    children[1].stderr.emit("data", "astro warning");
    children[1].stderr.emit("end");

    handlers.get("SIGINT")?.();
    const code = await promise;

    expect(code).toBe(0);
    expect(children[0].kill).toHaveBeenCalledWith("SIGINT");
    expect(children[1].kill).toHaveBeenCalledWith("SIGINT");
    expect(out.text).toContain("[saas] ready at http://localhost:3000\n");
    expect(err.text).toContain("[content] astro warning\n");
    expect(handlers.size).toBe(0);
  });

  test("propagates non-zero child exit code and terminates sibling process", async () => {
    const out = createCapture();
    const err = createCapture();
    const children = [createFakeChild(), createFakeChild()];
    let spawnIndex = 0;

    const promise = runDev([], {
      spawnImpl: vi.fn(() => children[spawnIndex++]),
      stdout: out.stream,
      stderr: err.stream,
      registerSignal: vi.fn(),
      unregisterSignal: vi.fn(),
    });

    children[0].exitCode = 2;
    children[0].emit("close", 2, null);

    const code = await promise;
    expect(code).toBe(2);
    expect(children[1].kill).toHaveBeenCalledWith("SIGTERM");
  });
});
