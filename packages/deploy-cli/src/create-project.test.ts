import { adoptionReport } from "./adoption-report.ts";
import { execFileSync } from "node:child_process";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  existsSync,
  rmSync,
  symlinkSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { parse as parseJsonc } from "jsonc-parser";
import {
  allowedTemplatePath,
  checkTools,
  command,
  createProject,
  customizeSite,
  readTemplate,
  resumeOptions,
  RepositoryNotFound,
  type Command,
  type CreateOptions,
} from "./create-project.js";

const roots: string[] = [];
const repository = resolve(import.meta.dirname, "../../..");
afterEach(() => {
  vi.unstubAllEnvs();
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

test("rebranding clears custom social links and still supports revisions before social configuration", () => {
  const source = readFileSync(resolve(repository, "packages/site-config/src/site.ts"), "utf8");
  const values = { brand: "New product", tagline: "Independent project" };
  const withLinks = source.replace(
    "social: []",
    'social: [{ label: "Upstream account", url: "https://upstream.example.test" }]',
  );
  expect(customizeSite(withLinks, values)).not.toContain("upstream.example.test");
  const customized = customizeSite(source, values);
  expect(customized).toContain(`${values.brand} guidebook`);
  expect(customized).toContain("origin: null");
  expect(customized).not.toContain("guides.sextant.ofyao.com");
  expect(customizeSite(source.replace("  social: [],\n", ""), values)).toContain(
    'name: "New product"',
  );
});

test("local migration commands cannot inherit another project's provider or persistence overrides", () => {
  const root = mkdtempSync(resolve(tmpdir(), "sextant-command-test-"));
  roots.push(root);
  const entry = resolve(root, "pnpm.cjs");
  writeFileSync(
    entry,
    "console.log(JSON.stringify({ provider: process.env.DATABASE_PROVIDER, state: process.env.SEXTANT_STATE_DIR, config: process.env.SEXTANT_WRANGLER_CONFIG }));",
  );
  vi.stubEnv("npm_execpath", entry);
  vi.stubEnv("DATABASE_PROVIDER", "postgres");
  vi.stubEnv("SEXTANT_STATE_DIR", "/other-project/state");
  vi.stubEnv("SEXTANT_WRANGLER_CONFIG", "/other-project/wrangler.jsonc");
  expect(JSON.parse(command("pnpm", ["db:migrate:local"], root))).toEqual({ provider: "d1" });
});
function fixture() {
  const root = mkdtempSync(resolve(tmpdir(), "sextant-create-test-"));
  roots.push(root);
  const source = resolve(root, "template");
  mkdirSync(source);
  const put = (name: string, text: string) => {
    const path = resolve(source, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, text);
  };
  put("package.json", '{"name":"sextant","scripts":{},"private":true}');
  put("pnpm-lock.yaml", "lockfileVersion: '9.0'\n");
  put(
    "packages/site-config/src/site.ts",
    readFileSync(resolve(repository, "packages/site-config/src/site.ts"), "utf8"),
  );
  put(
    "apps/saas/wrangler.jsonc",
    '{"account_id":"source-account","env":{"staging":{"name":"source-stage"}},"vars":{"EXAMPLE_SECRET":"must-not-copy"}}',
  );
  put(
    "packages/site-config/src/capabilities.ts",
    readFileSync(resolve(repository, "packages/site-config/src/capabilities.ts"), "utf8"),
  );
  put(
    "apps/saas/src/config/commerce.ts",
    readFileSync(resolve(repository, "apps/saas/src/config/commerce.ts"), "utf8"),
  );
  put("apps/content/wrangler.toml", 'name="source-content"\naccount_id="source-account"');
  put(
    "packages/content-trigger/wrangler.toml",
    'name="source-trigger"\naccount_id="source-account"\n[vars]\nGITHUB_REPOSITORY="source/private"',
  );
  put(
    "packages/guides-search/wrangler.toml",
    readFileSync(resolve(repository, "packages/guides-search/wrangler.toml"), "utf8"),
  );
  put(
    "packages/monitor/wrangler.json",
    readFileSync(resolve(repository, "packages/monitor/wrangler.json"), "utf8"),
  );
  put(".env", "SECRET=must-not-copy");
  put("apps/saas/.dev.vars", "SECRET=must-not-copy");
  put("apps/saas/.dev.vars.example", "SECRET=");
  put(".gitignore", ".sextant.local/\n.dev.vars\nnode_modules/\n");
  put(
    ".github/workflows/ci.yml",
    "if: github.ref == 'refs/heads/main' && github.event_name == 'push'\nif: github.ref == 'refs/heads/main' && github.event_name == 'push'\n",
  );
  const git = (args: string[]) => execFileSync("git", args, { cwd: source, stdio: "pipe" });
  git(["init", "-b", "main"]);
  git(["add", "--all"]);
  git(["add", "-f", "apps/saas/.dev.vars"]);
  git([
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.test",
    "commit",
    "-m",
    "fixture",
  ]);
  const calls: { tool: string; args: string[]; cwd: string }[] = [];
  const run: Command = (tool, args, cwd) => {
    calls.push({ tool, args, cwd });
    if (args[0] === "--version") return tool === "pnpm" ? "12.16.1" : "git version 2.50.0";
    if (args[0] === "config") return "Fixture";
    if (tool === "gh" && args[0] === "api") throw new RepositoryNotFound();
    if (tool === "gh" && args[1] === "view")
      return JSON.stringify({ id: "repo-fixture", nameWithOwner: "fixture/northstar" });
    if (tool === "git" && args[0] === "diff") return "package.json";
    return "";
  };
  const options: CreateOptions = {
    source,
    target: resolve(root, "northstar"),
    ref: "HEAD",
    name: "northstar",
    brand: "Northstar & Co",
    tagline: "Plan a better week",
    install: false,
    git: false,
    visibility: "private",
    deploy: false,
    database: "d1",
    dryRun: false,
    resume: false,
  };
  return { options, calls, run, put, git };
}

test("exports only committed source, resets cloud bindings and creates independent public/local settings", () => {
  const f = fixture();
  f.put("untracked.txt", "local-only");
  f.put("package.json", '{"name":"dirty-checkout"}');
  const state = createProject(f.options, f.run, () => {})!;
  const read = (path: string) => readFileSync(resolve(f.options.target, path), "utf8");
  expect(existsSync(resolve(f.options.target, ".git"))).toBe(false);
  expect(existsSync(resolve(f.options.target, ".env"))).toBe(false);
  expect(existsSync(resolve(f.options.target, "untracked.txt"))).toBe(false);
  expect(JSON.parse(read("package.json"))).toMatchObject({ name: "northstar", private: true });
  const wrangler = parseJsonc(read("apps/saas/wrangler.jsonc"));
  expect(wrangler).toMatchObject({
    name: "northstar-saas",
    vars: { APP_ENV: "development", PUBLIC_SITE_URL: "http://localhost:3000" },
  });
  expect(wrangler.account_id).toBeUndefined();
  expect(wrangler.env).toBeUndefined();
  expect(read("apps/saas/wrangler.jsonc")).not.toContain("must-not-copy");
  expect(read("apps/content/wrangler.toml")).not.toContain("source-account");
  expect(read("packages/content-trigger/wrangler.toml")).toContain('name = "northstar-trigger"');
  expect(read("packages/content-trigger/wrangler.toml")).not.toContain("source-");
  expect(read("packages/content-trigger/wrangler.toml")).not.toContain("source/private");
  expect(read("packages/site-config/src/site.ts")).toContain('name: "Northstar & Co"');
  expect(read("packages/site-config/src/site.ts")).toContain("github: null");
  expect(read("packages/site-config/src/site.ts")).toContain("social: []");
  expect(read("apps/saas/.dev.vars")).toMatch(/BETTER_AUTH_SECRET=[\w-]{43}/);
  expect(read("apps/saas/.dev.vars")).not.toContain("must-not-copy");
  expect(read(".github/workflows/ci.yml").match(/SEXTANT_DEPLOY_ENABLED/g)).toHaveLength(2);
  expect(read("apps/content/wrangler.toml")).toContain('html_handling = "force-trailing-slash"');
  expect(state.files).not.toContain("apps/saas/.dev.vars");
  expect(f.calls.every((call) => call.args[0] === "--version")).toBe(true);
});

test("dry run checks tools and revision without creating targets or checking remote authentication", () => {
  const f = fixture();
  createProject(
    {
      ...f.options,
      dryRun: true,
      repo: "fixture/northstar",
      git: true,
      deploy: true,
      install: true,
      subdomain: "fixture",
      accountId: "a".repeat(32),
    },
    f.run,
    () => {},
  );
  expect(existsSync(f.options.target)).toBe(false);
  expect(f.calls.map((call) => call.args)).toEqual([["--version"], ["--version"]]);
});

test("exported development paths and commit history do not inherit an enclosing repository", () => {
  const f = fixture();
  for (const path of [
    "scripts/local-paths.mjs",
    "scripts/pnpm-command.mjs",
    "apps/saas/scripts/generate-commits.mjs",
  ])
    f.put(path, readFileSync(resolve(repository, path), "utf8"));
  f.git(["add", "."]);
  f.git([
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.test",
    "commit",
    "-m",
    "development helpers",
  ]);
  const target = resolve(f.options.source, "nested-export");
  const result = createProject({ ...f.options, target }, f.run, () => {})!;
  const env = { ...process.env };
  delete env.SEXTANT_STATE_DIR;
  const paths = JSON.parse(
    execFileSync(
      process.execPath,
      [
        "--input-type=module",
        "-e",
        'import { checkout, primary, state, revision } from "./scripts/local-paths.mjs"; console.log(JSON.stringify({ checkout, primary, state, revision: revision() }));',
      ],
      { cwd: target, env, encoding: "utf8" },
    ),
  );
  expect(paths).toEqual({
    checkout: result.target,
    primary: result.target,
    state: resolve(result.target, ".sextant.local/worker-state"),
    revision: result.revision,
  });
  execFileSync(process.execPath, ["apps/saas/scripts/generate-commits.mjs"], {
    cwd: target,
    stdio: "pipe",
  });
  expect(
    JSON.parse(readFileSync(resolve(target, "apps/saas/src/data/commits.json"), "utf8")),
  ).toEqual([]);
});

test("Git initialization refuses unrelated staged files and needs an independent author identity", () => {
  const f = fixture();
  const missingIdentity: Command = (tool, args, cwd) =>
    args[0] === "config" ? "" : f.run(tool, args, cwd);
  expect(() => createProject({ ...f.options, git: true }, missingIdentity, () => {})).toThrow(
    "git config --global user.name",
  );
  expect(existsSync(f.options.target)).toBe(false);
  const stagedSecret: Command = (tool, args, cwd) =>
    args[0] === "diff" ? "package.json\u0000apps/saas/.dev.vars\u0000" : f.run(tool, args, cwd);
  expect(() => createProject({ ...f.options, git: true }, stagedSecret, () => {})).toThrow(
    "Unexpected staged files",
  );
  expect(f.calls.some((call) => call.args[0] === "commit")).toBe(false);
});

test("noninteractive CLI requires a target and refuses new settings during resume", () => {
  const cli = resolve(repository, "packages/deploy-cli/src/create.ts");
  for (const args of [["--yes"], ["--target", "unused", "--resume", "--ref", "HEAD"]]) {
    try {
      execFileSync(process.execPath, [cli, ...args], {
        cwd: repository,
        encoding: "utf8",
        stdio: "pipe",
      });
      throw new Error("CLI unexpectedly succeeded");
    } catch (error) {
      expect(String((error as { stderr: string }).stderr)).toContain(
        args.includes("--resume") ? "Resume uses its saved plan" : "Provide --target",
      );
    }
  }
});

test("refuses nonempty destinations and target symlinks before commands or writes", () => {
  const f = fixture();
  mkdirSync(f.options.target);
  writeFileSync(resolve(f.options.target, "keep.txt"), "keep");
  expect(() => createProject(f.options, f.run, () => {})).toThrow("absent or empty");
  expect(f.calls).toHaveLength(0);
  const link = resolve(dirname(f.options.target), "linked");
  symlinkSync(f.options.target, link, "dir");
  expect(() => createProject({ ...f.options, target: link }, f.run, () => {})).toThrow(
    "absent or empty",
  );
  expect(readFileSync(resolve(f.options.target, "keep.txt"), "utf8")).toBe("keep");
});

test("failed install preserves files and secret; resume does not regenerate or overwrite edits", () => {
  const f = fixture();
  const failing: Command = (tool, args, cwd) => {
    if (args[0] === "install") throw new Error("fixture install failure");
    return f.run(tool, args, cwd);
  };
  expect(() => createProject({ ...f.options, install: true }, failing, () => {})).toThrow(
    "fixture install failure",
  );
  const secret = readFileSync(resolve(f.options.target, "apps/saas/.dev.vars"), "utf8");
  writeFileSync(resolve(f.options.target, "GETTING-STARTED.md"), "Owner edits");
  const saved = resumeOptions(f.options.target);
  const callsBefore = f.calls.length;
  createProject({ ...saved, dryRun: true }, f.run, () => {});
  expect(f.calls.slice(callsBefore).every((call) => call.args[0] === "--version")).toBe(true);
  const result = createProject(saved, f.run, () => {})!;
  expect(result.completed).toEqual(["install", "migrate"]);
  expect(readFileSync(resolve(f.options.target, "GETTING-STARTED.md"), "utf8")).toBe("Owner edits");
  expect(readFileSync(resolve(f.options.target, "apps/saas/.dev.vars"), "utf8")).toBe(secret);
  f.calls.length = 0;
  createProject(saved, f.run, () => {});
  expect(f.calls.map((call) => call.args)).toEqual([["--version"], ["--version"]]);
});

test("resume refuses mismatched project identity or path traversal in saved files", () => {
  const f = fixture();
  createProject(f.options, f.run, () => {});
  const statePath = resolve(f.options.target, ".sextant.local/create-state.json");
  const state = JSON.parse(readFileSync(statePath, "utf8"));
  state.files.push("../unrelated");
  writeFileSync(statePath, JSON.stringify(state));
  expect(() => resumeOptions(f.options.target)).toThrow("Cannot prove");
});

test("checks prerequisites and rejects malformed names before mutations", () => {
  const f = fixture();
  expect(() => checkTools(f.options, f.run, "22.20.0")).toThrow("22.23.4");
  expect(() => checkTools(f.options, () => "9.0.0")).toThrow("pnpm 12");
  expect(() => createProject({ ...f.options, name: "../escape" }, f.run)).toThrow("project name");
  expect(() => createProject({ ...f.options, brand: "Brand\nInjected" }, f.run)).toThrow(
    "single-line",
  );
  expect(existsSync(f.options.target)).toBe(false);
});

test("existing GitHub repositories are rejected before local export", () => {
  const f = fixture();
  const run: Command = (tool, args, cwd) =>
    tool === "gh" && args[0] === "api" ? '{"id":1}' : f.run(tool, args, cwd);
  expect(() => createProject({ ...f.options, repo: "fixture/northstar" }, run, () => {})).toThrow(
    "already exists",
  );
  expect(existsSync(f.options.target)).toBe(false);
});

test("GitHub push failure resumes only the recorded repository without a second create or force push", () => {
  const f = fixture();
  let fail = true;
  const run: Command = (tool, args, cwd) => {
    if (args[0] === "push" && fail) throw new Error("fixture push failure");
    return f.run(tool, args, cwd);
  };
  expect(() => createProject({ ...f.options, repo: "fixture/northstar" }, run, () => {})).toThrow(
    "fixture push failure",
  );
  fail = false;
  createProject(resumeOptions(f.options.target), run, () => {});
  expect(f.calls.filter((call) => call.tool === "gh" && call.args[1] === "create")).toHaveLength(1);
  expect(f.calls.some((call) => call.args.includes("--force"))).toBe(false);
  expect(
    f.calls.filter((call) => call.args[0] === "add").flatMap((call) => call.args),
  ).not.toContain("apps/saas/.dev.vars");
});

test("deployment reuses setup and failures preserve the completed local steps", () => {
  const f = fixture();
  const run: Command = (tool, args, cwd) => {
    if (args[0] === "deploy:setup") {
      f.run(tool, args, cwd);
      throw new Error("Cron capacity exhausted");
    }
    return f.run(tool, args, cwd);
  };
  expect(() =>
    createProject(
      {
        ...f.options,
        install: true,
        deploy: true,
        subdomain: "test-account",
        accountId: "a".repeat(32),
      },
      run,
      () => {},
    ),
  ).toThrow("Cron capacity");
  expect(f.calls.find((call) => call.args[0] === "deploy:setup")?.args).toContain("--yes");
  expect(
    JSON.parse(readFileSync(resolve(f.options.target, ".sextant.local/create-state.json"), "utf8"))
      .completed,
  ).toEqual(["install", "migrate"]);
  expect(f.calls.some((call) => call.args.includes("delete"))).toBe(false);
});

test("regular-file export rejects symlinks and filters local/credential paths", () => {
  for (const path of [
    "../elsewhere",
    ".worktrees/a/file",
    "apps/saas/.dev.vars",
    "apps/saas/.dev.vars.staging",
    ".env.production",
    "private.key",
    "node_modules/pkg/index.js",
    ".sextant.local/state.json",
  ])
    expect(allowedTemplatePath(path)).toBe(false);
  expect(allowedTemplatePath("apps/saas/.dev.vars.example")).toBe(true);
  const f = fixture();
  symlinkSync("package.json", resolve(f.options.source, "alias.json"));
  f.git(["add", "alias.json"]);
  f.git([
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.test",
    "commit",
    "-m",
    "symlink",
  ]);
  expect(() => readTemplate(f.options.source, "HEAD")).toThrow("symlink");
});

test.each(["free-tool", "subscription-saas", "ai-credit"] as const)(
  "%s preset writes coherent public config and survives saved resume",
  (preset) => {
    const f = fixture();
    createProject({ ...f.options, preset }, f.run, () => {});
    const target = f.options.target;
    const caps = readFileSync(resolve(target, "packages/site-config/src/capabilities.ts"), "utf8");
    const site = readFileSync(resolve(target, "packages/site-config/src/site.ts"), "utf8");
    const config = parseJsonc(readFileSync(resolve(target, "apps/saas/wrangler.jsonc"), "utf8"));
    expect(site).toContain('homepage: "product"');
    const guide = readFileSync(resolve(target, "GETTING-STARTED.md"), "utf8");
    expect(guide).toContain("The creator set");
    expect(guide).toContain(preset);
    expect(caps).toContain(`ai: ${preset === "ai-credit"}`);
    expect(Boolean(config.ai)).toBe(preset === "ai-credit");
    expect(config.triggers.crons).toEqual([]);
    expect(config.r2_buckets).toHaveLength(1);
    expect(config.queues.producers).toHaveLength(1);
    expect(resumeOptions(target).preset).toBe(preset);
    createProject(resumeOptions(target), f.run, () => {});
    expect(readFileSync(resolve(target, "packages/site-config/src/capabilities.ts"), "utf8")).toBe(
      caps,
    );
  },
);

test("local adoption reports distinguish export, failure, resume and matching deployment evidence", () => {
  const f = fixture();
  createProject(f.options, f.run, () => {});
  const exported = adoptionReport(f.options.target);
  expect(exported.milestones).toMatchObject({
    exported: true,
    dependenciesInstalled: false,
    localDatabaseMigrated: false,
    deployment: { recorded: false },
  });
  expect(JSON.stringify(exported)).not.toMatch(
    /northstar|source-account|target|options|projectId|must-not-copy/,
  );
  const manifest = JSON.parse(
    readFileSync(resolve(f.options.target, "sextant.project.json"), "utf8"),
  );
  const receipt = resolve(f.options.target, ".sextant.local/adoption-deployment.json");
  const evidence = {
    version: 1,
    projectId: manifest.id,
    verifiedAt: new Date(Date.now() - 1000).toISOString(),
    database: "d1",
  };
  writeFileSync(receipt, JSON.stringify(evidence));
  expect(adoptionReport(f.options.target).milestones.deployment).toEqual({
    recorded: true,
    verifiedAt: evidence.verifiedAt,
    database: "d1",
  });
  writeFileSync(receipt, JSON.stringify({ ...evidence, projectId: "other-project" }));
  expect(() => adoptionReport(f.options.target)).toThrow("unrelated");
  writeFileSync(
    receipt,
    JSON.stringify({ ...evidence, verifiedAt: new Date(Date.now() + 60000).toISOString() }),
  );
  expect(() => adoptionReport(f.options.target)).toThrow("Invalid");
  const failing = fixture();
  const options = { ...failing.options, install: true };
  expect(() =>
    createProject(
      options,
      (tool, args, cwd) => {
        if (args[0] === "db:migrate:local") throw new Error("migration unavailable");
        return failing.run(tool, args, cwd);
      },
      () => {},
    ),
  ).toThrow("migration unavailable");
  expect(adoptionReport(options.target).milestones).toMatchObject({
    dependenciesInstalled: true,
    localDatabaseMigrated: false,
    deployment: { recorded: false },
  });
  createProject({ ...options, resume: true }, failing.run, () => {});
  expect(adoptionReport(options.target).milestones.localDatabaseMigrated).toBe(true);
  const dry = fixture();
  createProject({ ...dry.options, dryRun: true }, dry.run, () => {});
  expect(() => adoptionReport(dry.options.target)).toThrow();
});

test("scaffolds Creem Merchant-of-Record configuration when --payment creem is chosen", () => {
  const f = fixture();
  createProject({ ...f.options, payment: "creem" }, f.run, () => {});
  const wrangler = parseJsonc(
    readFileSync(resolve(f.options.target, "apps/saas/wrangler.jsonc"), "utf8"),
  );
  expect(wrangler.vars.PAYMENT_PROVIDER).toBe("creem");
  const devVars = readFileSync(resolve(f.options.target, "apps/saas/.dev.vars"), "utf8");
  expect(devVars).toContain("PAYMENT_PROVIDER=creem");
  expect(devVars).toContain("# CREEM_API_KEY=creem_test_...");
});

test("sanitizes guides-search and monitor Wrangler configs and excludes internal template files", () => {
  expect(allowedTemplatePath(".gemini-task/run/brief.md")).toBe(false);
  expect(allowedTemplatePath("tmp/scratch.txt")).toBe(false);
  expect(allowedTemplatePath("CHANGELOG.md")).toBe(false);
  expect(allowedTemplatePath("TODO.md")).toBe(false);
  expect(allowedTemplatePath("docs/archive")).toBe(false);
  expect(allowedTemplatePath("docs/archive/PLAN.md")).toBe(false);
  expect(allowedTemplatePath("docs/assets")).toBe(false);
  expect(allowedTemplatePath("docs/assets/preview.png")).toBe(false);
  const f = fixture();
  f.put("CHANGELOG.md", "# Upstream changelog\n");
  f.put("TODO.md", "# Upstream task index\n");
  f.put("docs/archive/PLAN.md", "# Archived plan\n");
  f.put("docs/assets/preview.png", "fake-png");
  f.put("README.md", "# Sextant\nhttps://sextant.ofyao.com\nAllureCurtain/sextant\n");
  f.put("AGENTS.md", "# Upstream AGENTS\nUpdate TODO.md on every PR.\n");
  f.git([
    "add",
    "CHANGELOG.md",
    "TODO.md",
    "docs/archive/PLAN.md",
    "docs/assets/preview.png",
    "README.md",
    "AGENTS.md",
  ]);
  f.git([
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.test",
    "commit",
    "-m",
    "add upstream internal files",
  ]);
  createProject(f.options, f.run, () => {});
  expect(existsSync(resolve(f.options.target, "CHANGELOG.md"))).toBe(false);
  expect(existsSync(resolve(f.options.target, "TODO.md"))).toBe(false);
  expect(existsSync(resolve(f.options.target, "docs/archive/PLAN.md"))).toBe(false);
  expect(existsSync(resolve(f.options.target, "docs/assets/preview.png"))).toBe(false);
  const read = (path: string) => readFileSync(resolve(f.options.target, path), "utf8");
  const guidesSearch = read("packages/guides-search/wrangler.toml");
  expect(guidesSearch).toContain('name = "northstar-guides-search"');
  expect(guidesSearch).toContain('GUIDE_ORIGIN = "http://localhost:4321"');
  expect(guidesSearch).not.toMatch(/785777\.xyz|ofyao\.com|sextant-|134577430493460/);
  const monitorRaw = read("packages/monitor/wrangler.json");
  expect(monitorRaw).not.toMatch(/785777\.xyz|ofyao\.com|sextant-|134577430493460/);
  const monitor = JSON.parse(monitorRaw) as {
    name: string;
    durable_objects: { bindings: unknown[] };
  };
  expect(monitor.name).toBe("northstar-monitor");
  expect(monitor.durable_objects.bindings).toHaveLength(1);

  const readme = read("README.md");
  expect(readme).toContain("# Northstar & Co");
  expect(readme).toContain("Plan a better week");
  expect(readme).toContain("pnpm dev");
  expect(readme).toContain("pnpm run doctor");
  expect(readme).toContain("(GETTING-STARTED.md)");
  expect(readme).toContain("packages/site-config/src/site.ts");
  expect(readme).toContain("/docs/api");
  expect(readme).toContain("/api/mcp");
  expect(readme).not.toMatch(/AllureCurtain\/sextant|785777\.xyz|ofyao\.com/);

  const agents = read("AGENTS.md");
  expect(agents).toContain("Northstar & Co");
  expect(agents).toContain("(GETTING-STARTED.md)");
  expect(agents).toContain("apps/saas/src/server/routes/custom.ts");
  expect(agents).toContain("pnpm check:boundaries");
  expect(agents).not.toMatch(/TODO\.md|785777\.xyz|ofyao\.com/);

  const gettingStarted = read("GETTING-STARTED.md");
  expect(gettingStarted).toContain("The full preset opens");
  expect(gettingStarted).toContain("pnpm run doctor");
  expect(gettingStarted).toContain("pnpm dev");
  expect(gettingStarted).toContain("apps/saas/src/routes/index.tsx");
  expect(gettingStarted).toContain("apps/saas/src/components/product-home.tsx");
  expect(gettingStarted).toContain("productHome.getStarted");
  expect(gettingStarted).toContain("useHydrated");
  expect(gettingStarted).toContain("/signup");
  expect(gettingStarted).toContain("apps/content/src/data/publications.ts");
  expect(gettingStarted).toContain("content.featuredId");
  expect(gettingStarted).toContain("desktop and a phone viewport");
  expect(gettingStarted).toContain("expected and observed results");
  expect(gettingStarted).toContain("START.md");
  expect(gettingStarted).toContain("/docs/api");
  expect(gettingStarted).toContain("pnpm admin");
  expect(gettingStarted).toContain("/api/mcp");
});

test("subscription-saas preset with default d1 database omits postgres CI job and rewrites deploy needs", () => {
  const f = fixture();
  f.put(
    ".github/workflows/ci.yml",
    readFileSync(resolve(repository, ".github/workflows/ci.yml"), "utf8"),
  );
  f.git(["add", ".github/workflows/ci.yml"]);
  f.git([
    "-c",
    "user.name=Fixture",
    "-c",
    "user.email=fixture@example.test",
    "commit",
    "-m",
    "use template ci workflow",
  ]);
  createProject({ ...f.options, preset: "subscription-saas" }, f.run, () => {});
  const ci = readFileSync(resolve(f.options.target, ".github/workflows/ci.yml"), "utf8");
  expect(ci).not.toContain("  postgres:\n");
  expect(ci).not.toContain("postgres:17-alpine");
  expect(ci).not.toContain("d1-integration");
  expect(ci.match(/needs: \[checks\]/g)).toHaveLength(2);
  expect(ci.match(/SEXTANT_DEPLOY_ENABLED/g)).toHaveLength(2);
});

test("scaffolds Alipay and WeChat Pay configuration when --payment alipay or wechat is chosen", () => {
  const alipayFixture = fixture();
  createProject({ ...alipayFixture.options, payment: "alipay" }, alipayFixture.run, () => {});
  const alipayWrangler = parseJsonc(
    readFileSync(resolve(alipayFixture.options.target, "apps/saas/wrangler.jsonc"), "utf8"),
  );
  expect(alipayWrangler.vars.PAYMENT_PROVIDER).toBe("alipay");
  const alipayDevVars = readFileSync(
    resolve(alipayFixture.options.target, "apps/saas/.dev.vars"),
    "utf8",
  );
  expect(alipayDevVars).toContain("PAYMENT_PROVIDER=alipay");
  expect(alipayDevVars).toContain("# ALIPAY_MODE=test");
  expect(alipayDevVars).toContain("# ALIPAY_APP_ID=...");
  expect(alipayDevVars).toContain("# ALIPAY_PRIVATE_KEY=...");
  expect(alipayDevVars).toContain("# ALIPAY_PUBLIC_KEY=...");

  const wechatFixture = fixture();
  createProject({ ...wechatFixture.options, payment: "wechat" }, wechatFixture.run, () => {});
  const wechatWrangler = parseJsonc(
    readFileSync(resolve(wechatFixture.options.target, "apps/saas/wrangler.jsonc"), "utf8"),
  );
  expect(wechatWrangler.vars.PAYMENT_PROVIDER).toBe("wechat");
  const wechatDevVars = readFileSync(
    resolve(wechatFixture.options.target, "apps/saas/.dev.vars"),
    "utf8",
  );
  expect(wechatDevVars).toContain("PAYMENT_PROVIDER=wechat");
  expect(wechatDevVars).toContain("# WECHAT_MODE=test");
  expect(wechatDevVars).toContain("# WECHAT_APP_ID=...");
  expect(wechatDevVars).toContain("# WECHAT_MCH_ID=...");
  expect(wechatDevVars).toContain("# WECHAT_MCH_SERIAL_NO=...");
  expect(wechatDevVars).toContain("# WECHAT_PRIVATE_KEY=...");
  expect(wechatDevVars).toContain("# WECHAT_API_V3_KEY=...");
  expect(wechatDevVars).toContain("# WECHAT_PUBLIC_KEY=...");
  expect(wechatDevVars).toContain("# WECHAT_PUBLIC_KEY_ID=...");
});
