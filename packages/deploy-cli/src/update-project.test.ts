import { execFileSync } from "node:child_process";
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { afterEach, expect, test } from "vitest";
import {
  prepareUpdate,
  protectedUpdateReason,
  verifyUpdateBundle,
  type UpdateOptions,
} from "./update-project.js";
import { readTemplate } from "./create-project.js";

const roots: string[] = [];
afterEach(() => {
  for (const path of roots.splice(0)) rmSync(path, { recursive: true, force: true });
});
function git(cwd: string, args: string[]) {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: "pipe" }).trim();
}
function put(root: string, name: string, contents: string | Buffer) {
  mkdirSync(dirname(resolve(root, name)), { recursive: true });
  writeFileSync(resolve(root, name), contents);
}
function commit(root: string) {
  git(root, ["add", "--all"]);
  git(root, ["commit", "-m", "Fixture revision"]);
  return git(root, ["rev-parse", "HEAD"]);
}
function init(root: string) {
  mkdirSync(root);
  git(root, ["init", "-b", "main"]);
  git(root, ["config", "user.name", "Fixture"]);
  git(root, ["config", "user.email", "fixture@example.test"]);
}
function fixture() {
  const root = mkdtempSync(resolve(tmpdir(), "sextant-update-test-"));
  roots.push(root);
  const source = resolve(root, "template");
  const target = resolve(root, "product");
  init(source);
  const code =
    Array.from({ length: 12 }, (_, index) => `export const value${index} = ${index};`).join("\n") +
    "\n";
  for (const [path, contents] of Object.entries({
    "package.json": '{"name":"sextant","scripts":{}}\n',
    "pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
    "packages/site-config/src/site.ts": 'export const brand = "Template";\n',
    "apps/saas/wrangler.jsonc": '{"name":"template-saas","d1_databases":[]}\n',
    "apps/content/wrangler.toml": 'name = "template-content"\n',
    ".github/workflows/ci.yml": "name: Template\n",
    ".gitignore": ".sextant.local/\n.worktrees/\n.env\n.dev.vars\n",
    "apps/saas/src/data/commits.json": "[]\n",
    "apps/saas/drizzle/0000_initial.sql": "-- baseline\n",
    "apps/saas/drizzle-postgres/0000_initial.sql": "-- baseline\n",
    "src/code.ts": code,
    "src/obsolete.ts": "export const obsolete = true;\n",
    "scripts/tool.mjs": "console.log('tool');\n",
    "src/file.bin": Buffer.from([0, 1, 2, 3, 255]),
  }))
    put(source, path, contents);
  put(source, ".env", "SOURCE_SECRET=never-export-this\n");
  git(source, ["add", "-f", ".env"]);
  const base = commit(source);
  init(target);
  for (const [path, contents] of readTemplate(source, base).files) put(target, path, contents);
  put(target, "package.json", '{"name":"product","scripts":{}}\n');
  put(target, "packages/site-config/src/site.ts", 'export const brand = "My Product";\n');
  put(
    target,
    "apps/saas/wrangler.jsonc",
    '{"name":"product-saas","d1_databases":[{"database_id":"owned-resource"}]}\n',
  );
  put(
    target,
    "sextant.project.json",
    JSON.stringify({ version: 1, id: "b".repeat(32), name: "product", templateRevision: base }),
  );
  put(target, "apps/saas/.dev.vars", "PRIVATE_SECRET=keep-private\n");
  const productHead = commit(target);
  const options: UpdateOptions = {
    source,
    target,
    ref: "HEAD",
    output: resolve(root, "bundle"),
    dryRun: false,
  };
  const worktree = () => {
    const path = resolve(target, ".worktrees/update");
    git(target, ["worktree", "add", "-b", "chore/update-template", path, "main"]);
    return path;
  };
  return { root, source, target, base, productHead, options, worktree, code };
}

function upstream(f: ReturnType<typeof fixture>) {
  put(f.source, "src/code.ts", f.code.replace("value9 = 9", "value9 = 90"));
  put(f.source, "src/added.ts", "export const added = true;\n");
  rmSync(resolve(f.source, "src/obsolete.ts"));
  put(f.source, "src/file.bin", Buffer.from([0, 12, 23, 34, 255]));
  chmodSync(resolve(f.source, "scripts/tool.mjs"), 0o755);
  put(f.source, "packages/site-config/src/site.ts", 'export const brand = "New template";\n');
  put(f.source, "apps/saas/wrangler.jsonc", '{"name":"source-owned","d1_databases":[]}\n');
  put(f.source, ".github/workflows/ci.yml", "name: Updated template\n");
  put(f.source, "package.json", '{"name":"sextant","scripts":{"new-command":"node script.mjs"}}\n');
  put(f.source, "apps/saas/drizzle/0001_new.sql", "-- review new D1 migration\n");
  put(f.source, "apps/saas/drizzle-postgres/0001_new.sql", "-- review new PostgreSQL migration\n");
  put(f.source, ".env", "SOURCE_SECRET=still-never-export\n");
  return commit(f.source);
}

test("prepares independent-history patches and preserves local code, binary/mode changes and protected configuration", () => {
  const f = fixture();
  const next = upstream(f);
  put(f.target, "src/code.ts", f.code.replace("value0 = 0", "value0 = 100"));
  commit(f.target);
  const originalManifest = readFileSync(resolve(f.target, "sextant.project.json"));
  const plan = prepareUpdate(f.options, () => {});
  expect(plan.from).toBe(f.base);
  expect(plan.to).toBe(next);
  expect(plan.excludedFiles).toBe(1);
  const patch = readFileSync(resolve(f.options.output!, "source.patch"), "utf8");
  const protectedPatch = readFileSync(resolve(f.options.output!, "protected.patch"), "utf8");
  expect(patch).not.toMatch(/wrangler|New template|new-command|0001_new|SOURCE_SECRET/);
  expect(protectedPatch).toContain("New template");
  expect(protectedPatch).toContain("0001_new.sql");
  expect(protectedPatch).not.toContain("SOURCE_SECRET");
  const checkout = f.worktree();
  git(checkout, ["fetch", "--no-tags", "--no-write-fetch-head", f.source, next]);
  git(checkout, ["apply", "--3way", resolve(f.options.output!, "source.patch")]);
  expect(readFileSync(resolve(checkout, "src/code.ts"), "utf8")).toContain("value0 = 100");
  expect(readFileSync(resolve(checkout, "src/code.ts"), "utf8")).toContain("value9 = 90");
  expect(existsSync(resolve(checkout, "src/added.ts"))).toBe(true);
  expect(existsSync(resolve(checkout, "src/obsolete.ts"))).toBe(false);
  expect(readFileSync(resolve(checkout, "src/file.bin"))).toEqual(
    Buffer.from([0, 12, 23, 34, 255]),
  );
  expect(git(checkout, ["ls-files", "--stage", "scripts/tool.mjs"])).toMatch(/^100755/);
  expect(readFileSync(resolve(checkout, "packages/site-config/src/site.ts"), "utf8")).toContain(
    "My Product",
  );
  expect(readFileSync(resolve(checkout, "apps/saas/wrangler.jsonc"), "utf8")).toContain(
    "owned-resource",
  );
  expect(readFileSync(resolve(f.target, "apps/saas/.dev.vars"), "utf8")).toContain("keep-private");
  expect(readFileSync(resolve(f.target, "sextant.project.json"))).toEqual(originalManifest);
  expect(git(f.target, ["status", "--porcelain"])).toBe("");
  expect(() => git(checkout, ["merge-base", "--is-ancestor", f.base, "HEAD"])).toThrow();
});

test("retains overlapping conflicts in the update worktree without changing the original checkout", () => {
  const f = fixture();
  const next = upstream(f);
  put(f.target, "src/code.ts", f.code.replace("value9 = 9", "value9 = 999"));
  commit(f.target);
  prepareUpdate(f.options, () => {});
  const checkout = f.worktree();
  git(checkout, ["fetch", "--no-tags", "--no-write-fetch-head", f.source, next]);
  expect(() =>
    git(checkout, ["apply", "--3way", resolve(f.options.output!, "source.patch")]),
  ).toThrow();
  expect(git(checkout, ["ls-files", "--unmerged"])).toContain("src/code.ts");
  expect(readFileSync(resolve(f.target, "src/code.ts"), "utf8")).toContain("value9 = 999");
  expect(git(f.target, ["status", "--porcelain"])).toBe("");
});

test("dry run is read-only and no-op bundles have empty patches", () => {
  const f = fixture();
  const index = readFileSync(resolve(f.target, ".git/index"));
  const plan = prepareUpdate({ ...f.options, dryRun: true }, () => {});
  expect(plan.changes).toEqual([]);
  expect(existsSync(f.options.output!)).toBe(false);
  expect(readFileSync(resolve(f.target, ".git/index"))).toEqual(index);
  prepareUpdate(f.options, () => {});
  expect(readFileSync(resolve(f.options.output!, "source.patch"), "utf8")).toBe("");
  expect(readFileSync(resolve(f.options.output!, "protected.patch"), "utf8")).toBe("");
  expect(
    JSON.parse(readFileSync(resolve(f.options.output!, "update.json"), "utf8")).sha256[
      "source.patch"
    ],
  ).toHaveLength(64);
});

test("refuses dirty or untracked product changes before writing a bundle", () => {
  const f = fixture();
  put(f.target, "work-in-progress.txt", "keep this\n");
  expect(() => prepareUpdate(f.options, () => {})).toThrow(/Commit or safely stash/);
  expect(existsSync(f.options.output!)).toBe(false);
});

test("refuses missing baseline objects and unrelated target revisions", () => {
  const f = fixture();
  const tree = git(f.source, ["rev-parse", "HEAD^{tree}"]);
  const unrelated = git(f.source, ["commit-tree", tree, "-m", "Unrelated root"]);
  expect(() => prepareUpdate({ ...f.options, ref: unrelated }, () => {})).toThrow(/descend/);
  const manifest = JSON.parse(readFileSync(resolve(f.target, "sextant.project.json"), "utf8"));
  manifest.templateRevision = "f".repeat(40);
  put(f.target, "sextant.project.json", JSON.stringify(manifest));
  commit(f.target);
  expect(() => prepareUpdate(f.options, () => {})).toThrow();
  expect(existsSync(f.options.output!)).toBe(false);
});

test("refuses existing/partial output and a bundle inside the product checkout", () => {
  const f = fixture();
  mkdirSync(f.options.output!);
  put(f.options.output!, "source.patch", "interrupted output");
  expect(() => prepareUpdate(f.options, () => {})).toThrow(/already exists/);
  expect(readFileSync(resolve(f.options.output!, "source.patch"), "utf8")).toBe(
    "interrupted output",
  );
  expect(() =>
    prepareUpdate({ ...f.options, output: resolve(f.target, ".sextant.local/update") }, () => {}),
  ).toThrow(/outside/);
});

test("refuses symlink roots, source files and product files", () => {
  const f = fixture();
  symlinkSync(f.target, resolve(f.root, "linked-product"));
  expect(() =>
    prepareUpdate({ ...f.options, target: resolve(f.root, "linked-product") }, () => {}),
  ).toThrow(/symlink/);
  symlinkSync("src/code.ts", resolve(f.source, "linked.ts"));
  commit(f.source);
  expect(() => prepareUpdate(f.options, () => {})).toThrow(/symlink/);
  symlinkSync("src/code.ts", resolve(f.target, "linked.ts"));
  commit(f.target);
  expect(() => prepareUpdate(f.options, () => {})).toThrow(/symlink/);
});

test("rejects a subdirectory or source checkout as the product target", () => {
  const f = fixture();
  expect(() => prepareUpdate({ ...f.options, target: resolve(f.target, "src") }, () => {})).toThrow(
    /checkout root/,
  );
  expect(() => prepareUpdate({ ...f.options, target: f.source }, () => {})).toThrow(/separate/);
});

test("verification detects a missing completion marker, modified patch and symlink artifact", () => {
  const f = fixture();
  upstream(f);
  prepareUpdate(f.options, () => {});
  expect(verifyUpdateBundle(f.options.output!).projectName).toBe("product");
  const path = resolve(f.options.output!, "source.patch");
  const original = readFileSync(path);
  writeFileSync(path, "tampered patch");
  expect(() => verifyUpdateBundle(f.options.output!)).toThrow(/checksum/);
  writeFileSync(path, original);
  rmSync(path);
  symlinkSync(resolve(f.source, "package.json"), path);
  expect(() => verifyUpdateBundle(f.options.output!)).toThrow(/unsafe/);
  rmSync(resolve(f.options.output!, "update.json"));
  expect(() => verifyUpdateBundle(f.options.output!)).toThrow(/Incomplete/);
});

test("product choices require individual review during template updates", () => {
  for (const path of [
    "packages/site-config/src/capabilities.ts",
    "apps/saas/src/config/commerce.ts",
    "deploy/studio-staging.json",
  ])
    expect(protectedUpdateReason(path)).toBe("Project identity and public configuration");
  for (const path of [
    "apps/saas/wrangler.jsonc",
    "packages/content-trigger/wrangler.toml",
    "packages/guides-search/wrangler.toml",
    "packages/monitor/wrangler.json",
  ])
    expect(protectedUpdateReason(path)).toBe(
      "Cloudflare resources, bindings and environment configuration",
    );
  for (const path of [
    "README.md",
    "AGENTS.md",
    "GETTING-STARTED.md",
    "apps/saas/src/data/commits.json",
  ])
    expect(protectedUpdateReason(path)).toBe("Generated project-specific content");
  expect(protectedUpdateReason("packages/site-config/src/capability-schema.ts")).toBeNull();
});

test("excludes upstream TODO.md and docs/archive changes from update bundles", () => {
  const f = fixture();
  put(f.source, "TODO.md", "# Internal template tasks\n");
  put(f.source, "docs/archive/PLAN.md", "# Archived template plan\n");
  commit(f.source);
  const plan = prepareUpdate(f.options, () => {});
  expect(plan.excludedFiles).toBe(2);
  expect(plan.changes).toEqual([]);
  expect(readFileSync(resolve(f.options.output!, "source.patch"), "utf8")).not.toMatch(
    /TODO\.md|docs\/archive/,
  );
  expect(readFileSync(resolve(f.options.output!, "protected.patch"), "utf8")).not.toMatch(
    /TODO\.md|docs\/archive/,
  );
});
