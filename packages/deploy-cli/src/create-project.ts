import { productWorkflow } from "./product-workflow.ts";
import {
  presetCapabilities,
  presetNames,
  type ProjectPreset,
} from "../../../scripts/capabilities.mjs";
import { presetCommerce } from "../../../scripts/project-presets.mjs";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmdirSync,
  writeFileSync,
} from "node:fs";
import { dirname, isAbsolute, resolve } from "node:path";
import { createRequire } from "node:module";
import ts from "typescript";
import { jobsConfig } from "../../../scripts/jobs-config.mjs";
import { pnpmCommand } from "../../../scripts/pnpm-command.mjs";
import { rateLimitBindings } from "../../../scripts/rate-limit-config.mjs";
import { projectSettings } from "./setup.ts";

export interface CreateOptions {
  source: string;
  target: string;
  ref: string;
  name: string;
  brand: string;
  preset?: ProjectPreset;
  payment?: "stripe" | "creem" | "alipay" | "wechat";
  tagline: string;
  install: boolean;
  git: boolean;
  repo?: string;
  visibility: "private" | "public";
  deploy: boolean;
  subdomain?: string;
  accountId?: string;
  database: "d1" | "postgres";
  hyperdrive?: string;
  dryRun: boolean;
  resume: boolean;
}
export class RepositoryNotFound extends Error {}

export type Command = (tool: "git" | "pnpm" | "gh", args: string[], cwd: string) => string;
export const command: Command = (tool, args, cwd) => {
  const invocation = tool === "pnpm" ? pnpmCommand(args) : { executable: tool, args };
  const env = { ...process.env };
  if (tool === "pnpm") {
    delete env.SEXTANT_STATE_DIR;
    delete env.SEXTANT_WRANGLER_CONFIG;
    if (args[0] === "db:migrate:local") env.DATABASE_PROVIDER = "d1";
  }
  try {
    return execFileSync(invocation.executable, invocation.args, {
      cwd,
      env,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch (error) {
    const output =
      error && typeof error === "object" && "stderr" in error ? String(error.stderr) : "";
    if (tool === "gh" && args[0] === "api" && /HTTP 404/.test(output))
      throw new RepositoryNotFound();
    const guidance = /cron.*(?:limit|maximum)|(?:limit|maximum).*cron/i.test(output)
      ? "Cloudflare Cron capacity is exhausted. Resolve account capacity and resume; existing schedules were not changed."
      : "Check the tool, authentication and connectivity; command output was omitted to protect provider data.";
    throw new Error(`${tool} ${args.slice(0, 2).join(" ")} failed. ${guidance}`);
  }
};

type Step = "install" | "migrate" | "deploy" | "git" | "repository" | "push";
interface State {
  version: 1;
  id: string;
  target: string;
  revision: string;
  options: Omit<CreateOptions, "dryRun" | "resume" | "source" | "ref">;
  files: string[];
  completed: Step[];
  repositoryId?: string;
  repositoryAttempted?: boolean;
}
const STATE = ".sextant.local/create-state.json";
const MANIFEST = "sextant.project.json";
const PAYMENT_PROVIDERS = ["stripe", "creem", "alipay", "wechat"] as const;

export function validateOptions(options: CreateOptions) {
  if (!presetNames.includes(options.preset ?? "full")) throw new Error("Unknown project preset");
  if (options.payment !== undefined && !PAYMENT_PROVIDERS.includes(options.payment))
    throw new Error("Choose --payment stripe, creem, alipay or wechat.");
  if (!/^[a-z0-9][a-z0-9-]{0,49}$/.test(options.name))
    throw new Error("Use a project name of 1–50 lowercase letters, digits or hyphens.");
  for (const [value, max] of [
    [options.brand, 80],
    [options.tagline, 160],
  ] as const)
    if (!value.trim() || value.length > max || /[\r\n]/.test(value) || value.includes("\u0000"))
      throw new Error("Brand and tagline must be nonempty single-line text (80/160 characters).");
  if (options.repo && !/^[a-zA-Z0-9][a-zA-Z0-9-]*\/[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(options.repo))
    throw new Error("Use --repo owner/name for the new GitHub repository.");
  if (!["private", "public"].includes(options.visibility))
    throw new Error("Invalid repository visibility.");
  if (!["d1", "postgres"].includes(options.database))
    throw new Error("Choose --database d1 or postgres.");
  if (options.deploy) {
    if (!options.install) throw new Error("Deployment requires dependency installation.");
    projectSettings(options.name, options.subdomain ?? "");
    if (!/^[a-f0-9]{32}$/i.test(options.accountId ?? ""))
      throw new Error("Deployment requires --account-id or CLOUDFLARE_ACCOUNT_ID.");
    if (options.database === "postgres" && !/^[a-f0-9]{32}$/i.test(options.hyperdrive ?? ""))
      throw new Error("PostgreSQL deployment requires --hyperdrive-id or HYPERDRIVE_ID.");
  }
}

export function checkTools(
  options: CreateOptions,
  run = command,
  nodeVersion = process.versions.node,
) {
  const [major, minor, patch] = nodeVersion.split(".").map(Number);
  if (major < 22 || (major === 22 && (minor < 23 || (minor === 23 && patch < 4))))
    throw new Error("Install Node 22.23.4 or newer before creating a project.");
  run("git", ["--version"], options.source);
  const pnpm = run("pnpm", ["--version"], options.source).trim();
  if (!/^\d+\.\d+\.\d+/.test(pnpm) || Number(pnpm.split(".")[0]) < 12)
    throw new Error("Install pnpm 12 or newer (the template pins its packageManager version).");
  if (options.dryRun) return;
  if (options.git || options.repo) {
    for (const field of ["user.name", "user.email"]) {
      try {
        if (run("git", ["config", "--global", "--get", field], options.source).trim()) continue;
      } catch {
        // A template checkout's local identity is not inherited by the new repository.
      }
      throw new Error(
        `Configure git config --global ${field} before requesting repository initialization.`,
      );
    }
  }
  if (options.repo) {
    run("gh", ["auth", "status"], options.source);
    if (!options.resume) {
      try {
        run("gh", ["api", `repos/${options.repo}`], options.source);
      } catch (error) {
        if (error instanceof RepositoryNotFound) return;
        throw error;
      }
      throw new Error(
        "GitHub repository already exists; choose a new --repo. No project files were written.",
      );
    }
  }
}

/** Copy tracked regular source files only, never local state or secrets. */
export function allowedTemplatePath(path: string) {
  const parts = path.split("/");
  if (
    !path ||
    isAbsolute(path) ||
    path.includes("\\") ||
    [...path].some((char) => char.charCodeAt(0) < 32) ||
    parts.some((part) => !part || part === "." || part === "..")
  )
    return false;
  if (
    parts.some((part) =>
      [
        ".git",
        ".worktrees",
        ".sextant.local",
        ".gemini-task",
        "tmp",
        "node_modules",
        "dist",
        ".astro",
        ".wrangler",
        ".output",
        ".vercel",
        ".finesse",
        "coverage",
        "test-results",
        "playwright-report",
      ].includes(part),
    )
  )
    return false;
  const file = parts.at(-1)!;
  if (
    (file.startsWith(".env") || file.startsWith(".dev.vars")) &&
    ![".env.example", ".dev.vars.example"].includes(file)
  )
    return false;
  if (/\.(?:pem|key|p12|pfx|sqlite|sqlite3|db|log|local)$/.test(file)) return false;
  if (path === "CHANGELOG.md" || path === "TODO.md") return false;
  if (path === "docs/archive" || path.startsWith("docs/archive/")) return false;
  if (path === "docs/assets" || path.startsWith("docs/assets/")) return false;
  return path !== MANIFEST;
}

export function readTemplate(
  source: string,
  ref: string,
): { revision: string; files: Map<string, Buffer> } {
  const revision = command(
    "git",
    ["rev-parse", "--verify", "--end-of-options", `${ref}^{commit}`],
    source,
  ).trim();
  const entries = command("git", ["ls-tree", "-rz", "--full-tree", revision], source)
    .split("\u0000")
    .filter(Boolean)
    .map((line) => {
      const separator = line.indexOf("\t");
      const header = line.slice(0, separator);
      const path = line.slice(separator + 1);
      const [mode, type, oid] = header.split(" ");
      return { mode, type, oid, path };
    })
    .filter(({ path }) => allowedTemplatePath(path));
  if (entries.some(({ mode, type }) => type !== "blob" || !["100644", "100755"].includes(mode)))
    throw new Error(
      "Template contains a symlink or submodule; only regular source files are supported.",
    );
  const blobs = execFileSync("git", ["cat-file", "--batch"], {
    cwd: source,
    input: entries.map(({ oid }) => oid).join("\n") + "\n",
    maxBuffer: 64 * 1024 * 1024,
  });
  let offset = 0;
  const files = new Map<string, Buffer>();
  for (const entry of entries) {
    const end = blobs.indexOf(10, offset);
    const [oid, type, length] = blobs.subarray(offset, end).toString().split(" ");
    const size = Number(length);
    if (oid !== entry.oid || type !== "blob" || !Number.isSafeInteger(size) || size < 0)
      throw new Error("Invalid template object stream.");
    offset = end + 1;
    files.set(entry.path, blobs.subarray(offset, offset + size));
    offset += size + 1;
  }
  for (const path of [
    "package.json",
    "pnpm-lock.yaml",
    "packages/site-config/src/site.ts",
    "apps/saas/wrangler.jsonc",
    "apps/content/wrangler.toml",
  ])
    if (!files.has(path)) throw new Error(`Template revision is missing ${path}.`);
  return { revision, files };
}

/** Edit literal public fields without evaluating TypeScript from the template. */
export function customizeSite(
  source: string,
  options: Pick<CreateOptions, "brand" | "tagline" | "repo" | "preset">,
) {
  const ast = ts.createSourceFile(
    "site.ts",
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TS,
  );
  const replacements = new Map<string, unknown>([
    ["brand.name", options.brand],
    ["brand.tagline", options.tagline],
    ["seo.saasDescription", options.tagline],
    ["seo.contentDescription", options.tagline],
    ["content.title", `${options.brand} guidebook`],
    ["content.metaTitle", `${options.brand} guides`],
    ["content.origin", null],
    ["content.description", options.tagline],
    ["seo.saasImage", null],
    ["seo.contentImage", null],
    ["seo.saasIcon", null],
    ["seo.contentIcon", null],
    ["contact.email", null],
    ["contact.securityEmail", null],
    ["contact.github", options.repo ? `https://github.com/${options.repo}` : null],
    ["contact.discord", null],
    ["social", []],
  ]);
  if (options.preset && options.preset !== "full") {
    const caps = presetCapabilities(options.preset);
    replacements.set("homepage", "product");
    replacements.set("navigation.app", [
      { key: "dashboard", label: "Dashboard" },
      ...(caps.ai
        ? [{ key: "playground", label: "AI workspace" }]
        : [{ key: "business:tools", label: "Tools", to: "/tools" }]),
      { key: "settings", label: "Settings" },
      { key: "admin", label: "Admin" },
    ]);
    replacements.set("navigation.account", [
      { key: "dashboard", label: "Dashboard" },
      { key: "profile", label: "Account settings" },
      ...(caps.billing ? [{ key: "billing", label: "Billing" }] : []),
    ]);
    replacements.set("navigation.public", [
      { to: "/tools", label: "Tools" },
      ...(caps.billing ? [{ to: "/pricing", label: "Pricing" }] : []),
      { to: "/blog", label: "Blog" },
    ]);
    replacements.set("widgets.newsletter", caps.newsletter);
  }
  const edits: { start: number; end: number; text: string }[] = [];
  const seen = new Set<string>();
  function object(node: ts.ObjectLiteralExpression, parent = "") {
    for (const property of node.properties) {
      if (!ts.isPropertyAssignment(property) || !ts.isIdentifier(property.name)) continue;
      const key = parent ? `${parent}.${property.name.text}` : property.name.text;
      if (replacements.has(key)) {
        seen.add(key);
        edits.push({
          start: property.initializer.getStart(ast),
          end: property.initializer.end,
          text: JSON.stringify(replacements.get(key)),
        });
      } else if (ts.isObjectLiteralExpression(property.initializer))
        object(property.initializer, key);
    }
  }
  function visit(node: ts.Node) {
    if (
      ts.isVariableDeclaration(node) &&
      node.name.getText(ast) === "siteConfig" &&
      node.initializer &&
      ts.isCallExpression(node.initializer)
    ) {
      const argument = node.initializer.arguments[0];
      if (argument && ts.isObjectLiteralExpression(argument)) object(argument);
    } else ts.forEachChild(node, visit);
  }
  visit(ast);
  // Older public-config revisions predate social links and hub copy.
  if (
    [...replacements.keys()].some(
      (key) => key !== "social" && !key.startsWith("content.") && !seen.has(key),
    )
  )
    throw new Error("Unsupported site configuration shape; use a compatible template revision.");
  for (const edit of edits.sort((a, b) => b.start - a.start))
    source = source.slice(0, edit.start) + edit.text + source.slice(edit.end);
  return source;
}

export function prepareFiles(
  files: Map<string, Buffer>,
  options: CreateOptions,
  revision: string,
  id: string,
) {
  const set = (path: string, text: string) => files.set(path, Buffer.from(text));
  const settings = projectSettings(options.name, "your-subdomain");
  const caps = presetCapabilities(options.preset ?? "full");
  if (options.preset && options.preset !== "full") {
    if (!files.has("packages/site-config/src/capabilities.ts"))
      throw new Error("This template revision does not support capability presets");
    set(
      "packages/site-config/src/capabilities.ts",
      `import { defineCapabilities } from "./capability-schema.ts";\nexport const capabilities = defineCapabilities(${JSON.stringify(caps, null, 2)});\n`,
    );
    const catalog = presetCommerce(options.preset);
    if (catalog)
      set(
        "apps/saas/src/config/commerce.ts",
        `import { defineCommerce } from "./commerce-schema.ts";\nexport const commerce = defineCommerce(${JSON.stringify(catalog, null, 2)});\n`,
      );
  }
  set(
    "packages/site-config/src/site.ts",
    customizeSite(files.get("packages/site-config/src/site.ts")!.toString(), options),
  );
  // A fresh configuration cannot retain source accounts, named environments or optional remote bindings.
  set(
    "apps/saas/wrangler.jsonc",
    JSON.stringify(
      {
        $schema: "node_modules/wrangler/config-schema.json",
        name: settings.saasName,
        main: "./src/server-entry.ts",
        compatibility_date: "2025-09-02",
        compatibility_flags: ["nodejs_compat"],
        observability: {
          enabled: true,
          redact_query_string: true,
          logs: { enabled: true, persist: true, invocation_logs: false },
          traces: { enabled: false },
        },
        d1_databases: [
          {
            binding: "DB",
            database_name: settings.databaseName,
            database_id: "00000000-0000-4000-8000-000000000001",
            migrations_dir: "drizzle",
          },
        ],
        r2_buckets: [{ binding: "BUCKET", bucket_name: settings.bucketName }],
        kv_namespaces: [{ binding: "KV", id: "0".repeat(32) }],
        ai: caps.ai ? { binding: "AI" } : undefined,
        ratelimits: rateLimitBindings(settings.saasName),
        queues: jobsConfig(settings.saasName),
        triggers: { crons: [] },
        vars: {
          APP_ENV: "development",
          DATABASE_PROVIDER: "d1",
          PAYMENT_PROVIDER: caps.billing ? (options.payment ?? "stripe") : "none",
          PUBLIC_SITE_URL: "http://localhost:3000",
        },
      },
      null,
      2,
    ) + "\n",
  );
  set(
    "apps/content/wrangler.toml",
    `name = "${settings.contentName}"\ncompatibility_date = "2025-09-02"\ncompatibility_flags = ["nodejs_compat"]\n\n[assets]\nhtml_handling = "force-trailing-slash"\n`,
  );
  if (files.has("packages/content-trigger/wrangler.toml")) {
    set(
      "packages/content-trigger/wrangler.toml",
      `name = "${options.name}-trigger"\nmain = "src/index.ts"\ncompatibility_date = "2026-11-20"\n\n[[durable_objects.bindings]]\nname = "REBUILD"\nclass_name = "ContentRebuild"\n\n[[migrations]]\ntag = "v1"\nnew_sqlite_classes = ["ContentRebuild"]\n`,
    );
  }
  if (files.has("packages/guides-search/wrangler.toml")) {
    set(
      "packages/guides-search/wrangler.toml",
      `name = "${options.name}-guides-search"\nmain = "src/index.ts"\ncompatibility_date = "2026-11-01"\nworkers_dev = false\npreview_urls = false\n\n# [[routes]]\n# pattern = "guides.your-domain/.well-known/search*"\n# zone_name = "your-domain"\n\n[vars]\nGUIDE_ORIGIN = "http://localhost:4321"\n\n# [[ai_search]]\n# binding = "GUIDES_SEARCH"\n# instance_name = "${options.name}-public-guides"\n\n# [[ratelimits]]\n# name = "GUIDES_QUERY_LIMIT"\n# namespace_id = "000000000000000"\n# simple = { limit = 30, period = 60 }\n`,
    );
  }
  if (files.has("packages/monitor/wrangler.json")) {
    const monitorConfig = JSON.parse(
      files.get("packages/monitor/wrangler.json")!.toString(),
    ) as Record<string, unknown>;
    monitorConfig.name = `${options.name}-monitor`;
    set("packages/monitor/wrangler.json", JSON.stringify(monitorConfig, null, 2) + "\n");
  }
  const selectedPayment = caps.billing ? (options.payment ?? "stripe") : "none";
  const paymentNotes =
    selectedPayment === "creem"
      ? "\nPAYMENT_PROVIDER=creem\n# CREEM_MODE=test\n# CREEM_API_KEY=creem_test_...\n# CREEM_WEBHOOK_SECRET=whsec_creem_...\n# CREEM_PRO_PRODUCT_ID=prod_...\n"
      : selectedPayment === "alipay"
        ? "\nPAYMENT_PROVIDER=alipay\n# ALIPAY_MODE=test\n# ALIPAY_APP_ID=...\n# ALIPAY_PRIVATE_KEY=...\n# ALIPAY_PUBLIC_KEY=...\n# ALIPAY_SELLER_ID=\n# ALIPAY_CHECKOUT_MODE=redirect\n"
        : selectedPayment === "wechat"
          ? "\nPAYMENT_PROVIDER=wechat\n# WECHAT_MODE=test\n# WECHAT_APP_ID=...\n# WECHAT_MCH_ID=...\n# WECHAT_MCH_SERIAL_NO=...\n# WECHAT_PRIVATE_KEY=...\n# WECHAT_API_V3_KEY=...\n# WECHAT_PUBLIC_KEY=...\n# WECHAT_PUBLIC_KEY_ID=...\n# WECHAT_CHECKOUT_MODE=qrcode\n"
          : selectedPayment === "stripe"
            ? "\n# STRIPE_MODE=test\n# STRIPE_SECRET_KEY=sk_test_...\n# STRIPE_WEBHOOK_SECRET=whsec_...\n# STRIPE_PRICE_ID=price_...\n# STRIPE_ALLOW_PROMOTION_CODES=true\n# STRIPE_INVOICE_CREATION=true\n"
            : "";
  set(
    "apps/saas/.dev.vars",
    `APP_ENV=development\nPUBLIC_SITE_URL=http://localhost:3000\nDATABASE_PROVIDER=d1\nEMAIL_PROVIDER=test\nBETTER_AUTH_SECRET=${randomBytes(32).toString("base64url")}\n${paymentNotes}`,
  );
  set("apps/saas/src/data/commits.json", "[]\n");
  const pkg = JSON.parse(files.get("package.json")!.toString());
  pkg.name = options.name;
  set("package.json", JSON.stringify(pkg, null, 2) + "\n");
  const ci = files.get(".github/workflows/ci.yml")?.toString();
  if (ci) {
    const workflow =
      options.preset && options.preset !== "full" ? productWorkflow(ci, options.database) : ci;
    set(
      ".github/workflows/ci.yml",
      workflow.replaceAll(
        "if: github.ref == 'refs/heads/main' && github.event_name == 'push'",
        "if: vars.SEXTANT_DEPLOY_ENABLED == 'true' && github.ref == 'refs/heads/main' && github.event_name == 'push'",
      ),
    );
  }
  set(
    MANIFEST,
    JSON.stringify(
      {
        version: 1,
        id,
        name: options.name,
        preset: options.preset ?? "full",
        templateRevision: revision,
      },
      null,
      2,
    ) + "\n",
  );
  const selectedPreset = options.preset ?? "full";
  const enabledCapabilities = Object.entries(caps)
    .filter(([, enabled]) => Boolean(enabled))
    .map(([key]) => key);
  const capabilitySummary = enabledCapabilities.length
    ? enabledCapabilities.map((key) => `\`${key}\``).join(", ")
    : "none";
  set(
    "README.md",
    `# ${options.brand}\n\n${options.tagline}\n\n## Project Configuration\n\n- **Preset**: \`${selectedPreset}\`\n- **Enabled capabilities**: ${capabilitySummary}\n- **Payment provider**: \`${selectedPayment}\`\n- **Hosted database**: \`${options.database}\` (local development uses disposable D1)\n\n## Quickstart\n\nFollow [the first local preview](GETTING-STARTED.md) to connect your homepage to a working product action.\n\n\`\`\`bash\npnpm run doctor\npnpm dev\n\`\`\`\n\n\`pnpm dev\` starts both the SaaS app (\`http://localhost:3000\`) and the Content site (\`http://localhost:4321\`) with prefixed logs. You can also run \`pnpm dev:saas\` and \`pnpm dev:content\` separately.\n\n## Everyday Commands\n\n| Command | Purpose |\n| --- | --- |\n| \`pnpm dev\` | Start SaaS app and Content site concurrently |\n| \`pnpm dev:saas\` | Start only the SaaS app (\`http://localhost:3000\`) |\n| \`pnpm dev:content\` | Start only the Content site (\`http://localhost:4321\`) |\n| \`pnpm run doctor\` | Check local configuration, secrets, and schema parity |\n| \`pnpm db:migrate:local\` | Apply local D1 database migrations |\n| \`pnpm typecheck\` | Run workspace TypeScript typechecks |\n| \`pnpm lint\` | Run ESLint across the workspace |\n| \`pnpm check:boundaries\` | Verify package import boundaries |\n| \`pnpm test\` | Run Vitest unit tests |\n| \`pnpm build\` | Build SaaS, Content, and Monitor bundles |\n| \`pnpm deploy:setup\` | Provision and configure Cloudflare deployment |\n\n## Key Customization Files\n\n- \`packages/site-config/src/site.ts\` — public brand identity, navigation, SEO defaults, and social links\n- \`apps/saas/src/config/commerce.ts\` — pricing plans, credit packs, and billing catalog\n- \`apps/saas/src/server/routes/custom.ts\` — custom product API routes\n- \`apps/content/src/data/publications.ts\` — content site publications and guide feeds\n\n## Next Steps & References\n\n- Read \`START.md\` and \`GETTING-STARTED.md\` for onboarding and pre-launch checks.\n- Browse \`docs/README.md\` for architecture, billing, auth, and deployment guides.\n- Inspect interactive API docs at \`/docs/api\` and MCP integration at \`/api/mcp\`.\n`,
  );
  set(
    "AGENTS.md",
    `# Agent Engineering Guide — ${options.brand}\n\nThis repository is the standalone product workspace for **${options.brand}**.\n\nStart with [GETTING-STARTED.md](GETTING-STARTED.md) to build and verify the first product workflow locally.\n\n## Workspace Architecture\n\n- \`apps/saas\` — Cloudflare Worker + TanStack Start SaaS application (auth, billing, credits, API, admin)\n- \`apps/content\` — Astro static/edge content and marketing site\n- \`packages/site-config\` — shared public brand config, navigation, and capability flags\n\n## Adding API Endpoints\n\n1. Declare request/response schemas and operation metadata in \`apps/saas/src/server/api.ts\`.\n2. Implement product-specific route handlers in \`apps/saas/src/server/routes/custom.ts\`.\n3. Keep \`/docs/api\` OpenAPI specs and \`/api/mcp\` tool contracts aligned with server handlers.\n\n## Key Commands\n\n- \`pnpm dev\` — run SaaS (\`:3000\`) and Content (\`:4321\`) dev servers together\n- \`pnpm typecheck\` — run strict TypeScript checks across all packages\n- \`pnpm lint\` — run type-aware ESLint\n- \`pnpm check:boundaries\` — enforce workspace import boundaries\n- \`pnpm test\` — run unit test suite\n- \`pnpm build\` — verify production builds\n\n## Hard Rules\n\n- **Never commit secrets**: keep provider keys and auth secrets in \`apps/saas/.dev.vars\` locally and Worker secrets in production; never expose secrets to client bundles.\n- **Integer money and credits**: store and compute all currency amounts (minor units) and credit balances as integers; never use floating-point arithmetic for balances or prices.\n- **API contract first**: define schemas and validation before implementing handlers; reject malformed payloads early.\n- **Verify webhooks**: always verify cryptographic signatures and enforce idempotency on payment and external webhooks.\n- **Respect boundaries**: keep \`apps/saas\`, \`apps/content\`, and \`packages/*\` decoupled according to \`pnpm check:boundaries\`.\n`,
  );
  const homepageStep =
    selectedPreset === "full"
      ? 'The full preset opens the Sextant showcase. Set `homepage: "product"` in `packages/site-config/src/site.ts` to use the product homepage.'
      : 'The creator set `homepage: "product"` in `packages/site-config/src/site.ts`.';
  set(
    "GETTING-STARTED.md",
    `# ${options.brand} — first local preview

Created from Sextant revision \`${revision}\` with the \`${selectedPreset}\` preset.

Choose one task a visitor can finish. Write down a sample input and the exact result you expect before changing the page.

## Run locally

${options.install ? "The creator installs dependencies and applies local migrations." : "You chose `--skip-install`. Run `pnpm install --frozen-lockfile` and `pnpm db:migrate:local` first."}
Use local D1 and the test mailbox, even if you chose PostgreSQL for hosting. This preview needs no cloud resources, paid accounts or model keys. Provider setup messages can wait.

\`\`\`bash
pnpm run doctor
pnpm dev
\`\`\`

Keep the server running in a dedicated terminal. Open the app at http://localhost:3000 and the guides at http://localhost:4321. Check the printed URLs if a port changes.

## Connect the primary action

1. ${homepageStep} Check the brand, tagline, navigation and SEO descriptions there.
2. Follow \`/\` from \`apps/saas/src/routes/index.tsx\` to \`ProductHome\` in \`apps/saas/src/components/product-home.tsx\`. Find \`productHome.getStarted\`. Its primary link leads to \`/signup\`. Replace it with a button that submits a labeled form or links directly to the task. Keep account creation available separately. For a client-side form, use \`useHydrated\` from \`apps/saas/src/lib/use-hydrated.ts\` to disable submission until the handler is ready.
3. Validate the input, perform the operation locally and show a visible result. Provide a useful error and let the visitor correct and retry. Use integer minor units for money. If a provider is essential, label any local simulation and describe what still needs live verification.

## Review both sites

Check the homepage examples, pricing, legal copy and \`apps/saas/src/content/blog/\`. Open \`apps/content/src/pages/index.astro\` and follow the featured guide. Replace the sample tutorial with a product walkthrough in \`apps/content/src/data/publications.ts\` and set \`content.featuredId\` in the shared site config to its published ID. Review \`apps/content/src/data/keywords.ts\` and the guide's product link. List any remaining sample material before handoff.

## Verify in a browser

- On desktop and a phone viewport (390 × 844), start at the homepage as a new visitor. Use the primary action, enter the sample input and compare the visible result with your expected value.
- Try invalid input, correct it and change the input again. Verify the result updates, the controls stay reachable and the page has no horizontal overflow or console errors.
- Open the featured guide and follow its link back to the product. Share both local URLs, the steps you tried, expected and observed results, and any unfinished content.

## Later launch steps

Review \`START.md\`, \`docs/CUSTOMIZATION.md\` and \`docs/PROJECT-CREATION.md\` before configuring providers or running \`pnpm deploy:setup\`. GitHub deployment requires repository secrets, variables and \`SEXTANT_DEPLOY_ENABLED=true\`. Explore \`/docs/api\`, \`pnpm admin\` and \`/api/mcp\` for API and agent operations.
`,
  );
  // Format rewritten source and markdown files through stdin, before the target exists.
  const prettier = createRequire(import.meta.url).resolve("prettier/bin/prettier.cjs");
  const creatorRoot = resolve(import.meta.dirname, "../../..");
  for (const path of [
    "packages/site-config/src/site.ts",
    "packages/site-config/src/capabilities.ts",
    "apps/saas/src/config/commerce.ts",
    "apps/saas/wrangler.jsonc",
    "README.md",
    "AGENTS.md",
    "GETTING-STARTED.md",
  ].filter((path) => files.has(path)))
    set(
      path,
      execFileSync(
        process.execPath,
        [
          prettier,
          "--config",
          resolve(creatorRoot, "prettier.config.mjs"),
          "--stdin-filepath",
          path,
        ],
        {
          cwd: creatorRoot,
          input: files.get(path),
          encoding: "utf8",
          stdio: ["pipe", "pipe", "pipe"],
        },
      ),
    );
  return files;
}

function save(state: State) {
  const path = resolve(state.target, STATE);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path + ".tmp", JSON.stringify(state, null, 2) + "\n", { mode: 0o600 });
  renameSync(path + ".tmp", path);
}
export function resumeOptions(target: string): CreateOptions {
  const state = loadState(resolve(target));
  return {
    ...state.options,
    source: state.target,
    ref: state.revision,
    resume: true,
    dryRun: false,
  };
}
/** Select completed local stages without exporting private creation options. */
export function creationProgress(target: string) {
  const state = loadState(target);
  if (!presetNames.includes(state.options.preset ?? "full"))
    throw new Error("Invalid saved preset.");
  return {
    id: state.id,
    templateRevision: state.revision,
    preset: state.options.preset ?? "full",
    completed: state.completed,
  };
}

function loadState(target: string): State {
  if (lstatSync(target).isSymbolicLink()) throw new Error("Project target must not be a symlink.");
  const state = JSON.parse(readFileSync(resolve(target, STATE), "utf8")) as State;
  const manifest = JSON.parse(readFileSync(resolve(target, MANIFEST), "utf8"));
  if (
    state.version !== 1 ||
    !/^[a-f0-9]{32}$/.test(state.id) ||
    !/^[a-f0-9]{40,64}$/.test(state.revision) ||
    state.target !== realpathSync(target) ||
    manifest.id !== state.id ||
    manifest.templateRevision !== state.revision ||
    !Array.isArray(state.completed) ||
    state.completed.some(
      (step) => !["install", "migrate", "deploy", "git", "repository", "push"].includes(step),
    ) ||
    !Array.isArray(state.files) ||
    state.files.some((file) => typeof file !== "string" || !allowedTemplatePath(file)) ||
    state.options?.target !== state.target ||
    state.options?.name !== manifest.name ||
    (state.options?.preset ?? "full") !== (manifest.preset ?? "full") ||
    (state.options?.payment !== undefined && !PAYMENT_PROVIDERS.includes(state.options.payment)) ||
    [state.options?.install, state.options?.git, state.options?.deploy].some(
      (value) => typeof value !== "boolean",
    )
  )
    throw new Error("Cannot prove this directory belongs to the saved creation run.");
  return state;
}

export function createProject(options: CreateOptions, run: Command = command, log = console.log) {
  validateOptions(options);
  let state: State;
  const target = resolve(options.target);
  if (options.resume) {
    state = loadState(target);
    options = { ...options, ...state.options, target };
    validateOptions(options);
    checkTools(options, run);
    if (options.dryRun) {
      log(
        `Resume ${target}; completed: ${state.completed.join(", ") || "export"}. No changes made.`,
      );
      return;
    }
  } else {
    if (
      existsSync(target) &&
      (lstatSync(target).isSymbolicLink() ||
        !lstatSync(target).isDirectory() ||
        readdirSync(target).length)
    )
      throw new Error(
        "Target must be absent or empty. To continue this CLI's project, use --resume.",
      );
    if (target === resolve(options.source))
      throw new Error("Target cannot be the template checkout.");
    checkTools(options, run);
    const template = readTemplate(options.source, options.ref);
    log(`Template: ${template.revision}\nProject: ${target}\nBrand: ${options.brand}`);
    log(
      `Plan: export → ${options.install ? "install → local migrations" : "leave dependencies for later"}${options.deploy ? " → Cloudflare deployment" : ""}${options.git || options.repo ? " → new Git history" : ""}${options.repo ? ` → ${options.visibility} GitHub repository ${options.repo}` : ""}`,
    );
    if (options.dryRun) {
      log("Dry run: no files, network requests or resources changed.");
      return;
    }
    mkdirSync(dirname(target), { recursive: true });
    const id = randomBytes(16).toString("hex");
    const files = prepareFiles(template.files, options, template.revision, id);
    const temp = mkdtempSync(resolve(dirname(target), ".sextant-create-"));
    try {
      for (const [path, contents] of files) {
        const destination = resolve(temp, path);
        mkdirSync(dirname(destination), { recursive: true });
        writeFileSync(destination, contents, {
          flag: "wx",
          mode: path.endsWith(".dev.vars") ? 0o600 : 0o644,
        });
      }
      if (existsSync(target)) rmdirSync(target); // Fails if another writer added files.
      renameSync(temp, target);
    } catch {
      throw new Error(
        `Could not finish export. Partial files are preserved at ${temp}; inspect them and retry with an empty target.`,
      );
    }
    const saved = { ...options };
    for (const key of ["source", "ref", "dryRun", "resume"] as const)
      Reflect.deleteProperty(saved, key);
    state = {
      version: 1,
      id,
      target: realpathSync(target),
      revision: template.revision,
      options: { ...saved, target: realpathSync(target) },
      files: [...files.keys()].filter(allowedTemplatePath),
      completed: [],
    };
    save(state);
  }
  const step = (name: Step, action: () => void) => {
    if (state.completed.includes(name)) return;
    log(`Starting ${name}…`);
    action();
    state.completed.push(name);
    save(state);
    log(`Completed ${name}.`);
  };
  try {
    if (options.install) {
      step("install", () => {
        run("pnpm", ["install", "--frozen-lockfile"], target);
      });
      step("migrate", () => {
        run("pnpm", ["db:migrate:local"], target);
      });
    }
    if (options.deploy)
      step("deploy", () => {
        run("pnpm", ["--filter", "@sextant/saas", "exec", "wrangler", "whoami"], target);
        log(
          "Deployment needs Cloudflare Queue/Cron capacity. Existing services and schedules are never paused automatically.",
        );
        run(
          "pnpm",
          [
            "deploy:setup",
            "--name",
            options.name,
            "--subdomain",
            options.subdomain!,
            "--account-id",
            options.accountId!,
            "--database",
            options.database,
            ...(options.hyperdrive ? ["--hyperdrive-id", options.hyperdrive] : []),
            "--yes",
          ],
          target,
        );
      });
    if (options.git || options.repo)
      step("git", () => {
        if (
          existsSync(resolve(target, ".git")) &&
          !lstatSync(resolve(target, ".git")).isDirectory()
        )
          throw new Error("Generated project Git directory was replaced; refusing initialization.");
        if (!existsSync(resolve(target, ".git"))) run("git", ["init", "-b", "main"], target);
        const paths = [...state.files, MANIFEST];
        for (let offset = 0; offset < paths.length; offset += 50)
          run("git", ["add", "--", ...paths.slice(offset, offset + 50)], target);
        const staged = run("git", ["diff", "--cached", "--name-only", "-z"], target)
          .split("\u0000")
          .filter(Boolean);
        if (staged.some((path) => !paths.includes(path)))
          throw new Error(
            "Unexpected staged files; unstage them before resuming project initialization.",
          );
        if (staged.length)
          run("git", ["commit", "-m", "Initialize independent Sextant project"], target);
      });
    if (options.repo) {
      step("repository", () => {
        if (state.repositoryAttempted)
          throw new Error(
            "A previous repository creation ended ambiguously. Verify the remote manually before retrying; no existing repository will be overwritten.",
          );
        state.repositoryAttempted = true;
        save(state);
        run("gh", ["repo", "create", options.repo!, `--${options.visibility}`], target);
        const repo = JSON.parse(
          run("gh", ["repo", "view", options.repo!, "--json", "id,nameWithOwner"], target),
        );
        if (repo.nameWithOwner.toLowerCase() !== options.repo!.toLowerCase())
          throw new Error("Unexpected GitHub repository identity.");
        state.repositoryId = repo.id;
      });
      step("push", () => {
        const repo = JSON.parse(
          run("gh", ["repo", "view", options.repo!, "--json", "id,nameWithOwner"], target),
        );
        if (repo.id !== state.repositoryId)
          throw new Error("GitHub repository identity changed; refusing push.");
        const url = `https://github.com/${options.repo}.git`;
        const remotes = run("git", ["remote"], target).trim().split(/\s+/);
        if (remotes.includes("origin")) {
          if (run("git", ["remote", "get-url", "origin"], target).trim() !== url)
            throw new Error("Unexpected origin; refusing push.");
        } else run("git", ["remote", "add", "origin", url], target);
        run("git", ["push", "-u", "origin", "main"], target);
      });
    }
    log(
      `Project ready: ${target}\n${options.install ? "Run pnpm dev to start both apps (or pnpm dev:saas and pnpm dev:content separately)." : "Run pnpm install and pnpm db:migrate:local before development."}\nFollow GETTING-STARTED.md to build and verify your first local product preview.`,
    );
    return state;
  } catch (error) {
    log(
      `Preserved project: ${target}\nCompleted: ${state.completed.join(", ") || "export"}\nResume from this template checkout: pnpm project:create --target ${JSON.stringify(target)} --resume\nIf Cloudflare reports a quota or Cron limit, resolve it in the account; this tool does not change other services.`,
    );
    throw error;
  }
}
