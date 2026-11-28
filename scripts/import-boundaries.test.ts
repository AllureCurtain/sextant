import { mkdtempSync, mkdirSync, rmSync, writeFileSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { afterEach, expect, it } from "vitest";
import { checkBoundaries, importsOf } from "./import-boundaries.mjs";

const roots: string[] = [];
function fixture() {
  const root = mkdtempSync(resolve(tmpdir(), "sextant-boundaries-"));
  roots.push(root);
  const put = (file: string, source: string) => {
    const path = resolve(root, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, source);
  };
  for (const name of ["site-config", "seo", "analytics", "email", "deploy", "content-trigger"])
    put(
      `packages/${name}/package.json`,
      JSON.stringify({
        name: `@sextant/${name}`,
        exports: { ".": "./src/index.ts", "./templates/*": "./src/templates/*.ts" },
      }),
    );
  for (const name of ["content", "saas"])
    put(
      `apps/${name}/package.json`,
      JSON.stringify({ name: `@sextant/${name}`, exports: "./src/index.ts" }),
    );
  put(
    "apps/saas/tsconfig.json",
    JSON.stringify({
      compilerOptions: {
        moduleResolution: "bundler",
        module: "esnext",
        paths: { "#/*": ["./src/*"], "@/*": ["./src/*"], "@private/*": ["./src/server/*"] },
      },
    }),
  );
  for (const file of [
    "packages/site-config/src/index.ts",
    "packages/seo/src/index.ts",
    "packages/analytics/src/index.ts",
    "packages/email/src/index.ts",
    "packages/email/src/templates/welcome.ts",
    "packages/content-trigger/src/index.ts",
    "packages/deploy/src/index.ts",
    "apps/saas/src/server/auth.ts",
    "apps/saas/src/server/api.ts",
    "apps/saas/src/server/data/index.ts",
    "apps/saas/src/db/schema.ts",
    "apps/saas/src/index.ts",
    "apps/content/src/index.ts",
  ])
    put(file, "export const value = 1;");
  return { root, put, errors: () => checkBoundaries(root).failures.join("\n") };
}
afterEach(() => roots.splice(0).forEach((root) => rmSync(root, { recursive: true, force: true })));

it.each([
  [
    "apps/saas/src/server/illegal.ts",
    'import.meta.glob("../db/*.ts");',
    "must use the data adapter",
  ],
  [
    "apps/saas/src/lib/illegal.ts",
    'import "@tanstack/react-start/server";',
    "Private runtime dependency",
  ],
  ["apps/saas/src/lib/illegal.ts", 'import "@private/missing";', "Unresolved"],
  ["apps/content/src/illegal.ts", "import.meta.glob(pattern);", "Computed imports"],
  ["apps/content/src/illegal.ts", "import {;", "parse failed"],
  ["apps/content/src/illegal.astro", "---\nimport {;\n---", "parse failed"],
  ["apps/content/src/illegal.ts", 'import "better-auth/react";', "Private runtime dependency"],
  ["apps/content/src/illegal.astro", '<script src="@sextant/email"></script>', "content -> email"],
  [
    "apps/content/src/illegal.astro",
    '---\nimport.meta.glob("../../saas/src/server/*.ts");\n---\n',
    "Glob crosses",
  ],
  ["apps/content/src/illegal.ts", 'import "@sextant/saas";', "content -> browser"],
  [
    "apps/content/src/illegal.ts",
    'import type { value } from "../../saas/src/server/auth";',
    "content -> server",
  ],
  ["apps/saas/src/illegal.ts", 'export * from "../../content/src/index";', "browser -> content"],
  [
    "packages/seo/src/illegal.ts",
    'export { value } from "../../../apps/saas/src/server/auth";',
    "public-package -> server",
  ],
  [
    "packages/site-config/src/illegal.ts",
    'await import("@sextant/email");',
    "public-package -> email",
  ],
  [
    "packages/analytics/src/illegal.ts",
    'const mail = require("@sextant/email/templates/welcome");',
    "public-package -> email",
  ],
  ["apps/content/src/illegal.ts", 'import "@sextant/deploy";', "content -> tooling"],
  [
    "packages/email/src/illegal.ts",
    'import "../../../apps/saas/src/server/auth";',
    "email -> server",
  ],
  [
    "packages/content-trigger/src/illegal.ts",
    'import "../../../apps/content/src/index";',
    "content-trigger -> content",
  ],
  [
    "apps/saas/src/components/illegal.tsx",
    'import { value } from "#/server/auth";',
    "browser -> server",
  ],
  ["apps/saas/src/lib/illegal.ts", 'await import("@/server/auth");', "browser -> server"],
  ["apps/saas/src/lib/illegal.ts", 'export * from "@private/auth";', "browser -> server"],
  [
    "apps/saas/src/lib/illegal.ts",
    'type Secret = import("../server/auth.js").Secret;',
    "browser -> server",
  ],
  [
    "apps/saas/src/lib/illegal.ts",
    'import Secret = require("../server/auth");',
    "browser -> server",
  ],
  ["apps/saas/src/server/api.ts", 'export * from "./auth";', "contract -> server"],
  ["apps/saas/src/server/service.ts", 'import "../db/schema";', "must use the data adapter"],
  ["apps/saas/src/server/service.ts", 'import { sql } from "drizzle-orm";', "Database drivers"],
  ["apps/saas/src/lib/illegal.ts", 'import "resend";', "Private runtime dependency"],
  ["packages/seo/src/illegal.ts", 'import "node:fs";', "Private runtime dependency"],
  ["apps/content/src/illegal.ts", "await import(moduleName);", "Computed imports"],
  ["apps/content/src/illegal.ts", 'import "@sextant/unknown";', "Unresolved"],
  ["apps/content/src/illegal.ts", 'import "./missing";', "Unresolved"],
  ["apps/saas/src/lib/illegal.ts", 'import.meta.glob("../server/*.ts");', "Glob crosses"],
  [
    "apps/content/src/illegal.astro",
    '---\nexport { value } from "../../saas/src/server/auth";\n---\n<p>Safe markup</p>',
    "content -> server",
  ],
  [
    "apps/content/src/illegal.astro",
    '<script>await import("../../saas/src/server/auth");</script>',
    "content -> server",
  ],
  [
    "apps/content/src/illegal.astro",
    '<script src="../../saas/src/server/auth.ts"></script>',
    "content -> server",
  ],
  ["apps/content/src/illegal.astro", '{await import("@sextant/email")}', "content -> email"],
  [
    "apps/content/src/illegal.astro",
    "<script>await import(moduleName);</script>",
    "Computed imports",
  ],
])("rejects %s using %s", (path, source, reason) => {
  const f = fixture();
  f.put(path, source);
  expect(f.errors()).toContain(reason);
});

it("allows the existing public contract and reviewed server-function bridges", () => {
  const f = fixture();
  f.put("apps/saas/src/lib/auth-server.ts", 'import "../server/auth";');
  f.put(
    "apps/saas/src/routes/valid.tsx",
    'import "#/lib/auth-server"; import type { value } from "#/server/api"; import "better-auth/react";',
  );
  f.put(
    "apps/saas/src/server/service.ts",
    'import "./data"; await import("@sextant/email/templates/welcome");',
  );
  f.put(
    "apps/saas/src/server/data/index.ts",
    'import "drizzle-orm"; import "pg"; import "../../db/schema";',
  );
  f.put("packages/email/src/index.ts", 'import "@sextant/site-config"; import "resend";');
  f.put(
    "apps/content/src/valid.astro",
    '---\nimport "@sextant/seo";\n---\n<script src="https://example.org/sdk.js"></script><script src="/pagefind/pagefind-ui.js"></script>',
  );
  f.put("apps/saas/src/content/blog/example.md", "# Public content");
  f.put(
    "apps/saas/src/lib/blog.ts",
    'import.meta.glob("../content/blog/*.md", { query: "?raw" });',
  );
  expect(f.errors()).toBe("");
});

it("catches a server leak through a shared barrel even when its consumer import is allowed", () => {
  const f = fixture();
  f.put("apps/content/src/index.ts", 'import "@sextant/seo";');
  f.put("packages/seo/src/index.ts", 'export * from "./barrel";');
  f.put("packages/seo/src/barrel.ts", 'export * from "@sextant/email";');
  expect(f.errors()).toContain("packages/seo/src/barrel.ts:1: Forbidden public-package -> email");
});

it("exempts Node tooling, tests and generated output as roots but rejects runtime imports of them", () => {
  const f = fixture();
  f.put("scripts/setup.mjs", 'import "../apps/saas/src/server/auth";');
  f.put("packages/deploy-cli/src/setup.ts", 'import "node:fs";');
  f.put("apps/content/src/example.test.ts", 'import "node:fs";');
  f.put("apps/content/dist/ignored.ts", 'import "@sextant/email";');
  f.put("apps/saas/src/routeTree.gen.ts", 'import "./routes/valid";');
  f.put("apps/saas/src/router.ts", 'import "./routeTree.gen";');
  expect(f.errors()).toBe("");
  f.put(
    "apps/content/src/index.ts",
    'import "./example.test"; import "../../../scripts/setup.mjs";',
  );
  expect(f.errors()).toContain("content -> test");
  expect(f.errors()).toContain("content -> tooling");
});

it("ignores import-like text in strings and comments but parses static template imports", () => {
  expect(
    importsOf('const example = `import "@sextant/email"`; // import("secret")\n', "sample.ts"),
  ).toEqual([]);
  expect(importsOf("await import(`@sextant/email`);", "sample.ts")).toMatchObject([
    { specifier: "@sextant/email" },
  ]);
});

it("accepts the actual repository", () => {
  expect(checkBoundaries(resolve(import.meta.dirname, "..")).failures).toEqual([]);
});

it("checks the physical destination behind a local symlink", () => {
  const f = fixture();
  symlinkSync(
    resolve(f.root, "apps/saas/src/server/auth.ts"),
    resolve(f.root, "apps/content/src/linked.ts"),
  );
  f.put("apps/content/src/index.ts", 'import "./linked";');
  expect(f.errors()).toContain("content -> server");
});
