#!/usr/bin/env node
import { basename, resolve } from "node:path";
import { createInterface } from "node:readline/promises";
import { parseArgs } from "node:util";
import { createProject, resumeOptions, type CreateOptions } from "./create-project.ts";

const source = resolve(import.meta.dirname, "../../..");
const { values } = parseArgs({
  options: {
    target: { type: "string" },
    name: { type: "string" },
    preset: { type: "string" },
    payment: { type: "string" },
    brand: { type: "string" },
    tagline: { type: "string" },
    ref: { type: "string" },
    "skip-install": { type: "boolean" },
    git: { type: "boolean" },
    repo: { type: "string" },
    visibility: { type: "string" },
    deploy: { type: "boolean" },
    subdomain: { type: "string" },
    "account-id": { type: "string" },
    database: { type: "string" },
    "hyperdrive-id": { type: "string" },
    "dry-run": { type: "boolean" },
    resume: { type: "boolean" },
    yes: { type: "boolean", short: "y" },
    help: { type: "boolean", short: "h" },
  },
});
if (values.help) {
  console.log(`Usage: pnpm project:create [options]
  --target PATH       Empty or new project directory (required without prompts)
  --name SLUG         Lowercase project/resource name
  --preset NAME       full (default), free-tool, subscription-saas, or ai-credit
  --payment PROVIDER  stripe (default), creem, alipay, or wechat
  --brand TEXT        Public brand name
  --tagline TEXT      Public tagline and initial SEO descriptions
  --ref REVISION      Local template Git revision (default HEAD)
  --skip-install     Export only; install and migrate later
  --git              Initialize independent Git history
  --repo OWNER/NAME   Create a new GitHub repo and push (implies --git)
  --visibility MODE   private (default) or public
  --deploy           Provision/deploy through existing deploy:setup
  --subdomain NAME    Cloudflare workers.dev account subdomain
  --account-id ID     Cloudflare account (or CLOUDFLARE_ACCOUNT_ID)
  --database MODE     Hosted d1 (default) or postgres; local starts on D1
  --hyperdrive-id ID  Dedicated PostgreSQL Hyperdrive (or HYPERDRIVE_ID)
  --dry-run          Read-only plan; no network/auth checks or writes
  --resume           Resume this CLI's saved plan; supply only --target
  --yes, -y          Use prompt defaults; never enables remote actions

Provider secrets stay in the environment. PostgreSQL deployment needs
DATABASE_MIGRATION_URL. GitHub CI deployment requires manual repository setup;
see docs/PROJECT-CREATION.md.`);
  process.exit(0);
}
const rl =
  process.stdin.isTTY && !values.yes && !values["dry-run"]
    ? createInterface({ input: process.stdin, output: process.stdout })
    : undefined;
async function ask(label: string, fallback = "") {
  if (!rl) return fallback;
  return (await rl.question(`${label}${fallback ? ` [${fallback}]` : ""}: `)).trim() || fallback;
}
try {
  if (rl && !values.resume) {
    console.log("Create a new Sextant project");
    console.log("Press Enter to accept the default value in [brackets].\n");
  }
  const target = values.target ?? (rl ? await ask("Project directory", "../my-sextant-app") : "");
  if (!target) throw new Error("Provide --target for non-interactive creation.");
  if (values.resume) {
    const explicitlySet = Object.keys(values).filter(
      (key) => !["target", "resume", "yes", "dry-run"].includes(key),
    );
    if (explicitlySet.length)
      throw new Error("Resume uses its saved plan; do not supply new project or remote settings.");
    const options = resumeOptions(target);
    createProject({ ...options, source, dryRun: values["dry-run"] ?? false });
  } else {
    const name =
      values.name ??
      (await ask(
        "Project name",
        basename(resolve(target))
          .toLowerCase()
          .replace(/[^a-z0-9-]/g, "-"),
      ));
    const brand = values.brand ?? (await ask("Public brand", name));
    const tagline =
      values.tagline ?? (await ask("Public tagline", "Build something worth sharing"));
    if (rl && !values.preset) {
      console.log(
        "Presets: full (all modules), subscription-saas (auth + billing), ai-credit (AI + credits), free-tool (no billing)",
      );
    }
    const selectedPreset = (values.preset ??
      (rl
        ? await ask("Project preset (full/subscription-saas/ai-credit/free-tool)", "full")
        : "full")) as CreateOptions["preset"];
    if (rl && selectedPreset !== "free-tool" && !values.payment) {
      console.log(
        "Payments: stripe (global cards), creem (Merchant of Record), alipay (CNY), wechat (CNY)",
      );
    }
    const payment =
      selectedPreset === "free-tool"
        ? undefined
        : ((values.payment ??
            (rl
              ? await ask("Payment provider (stripe/creem/alipay/wechat)", "stripe")
              : "stripe")) as CreateOptions["payment"]);
    if (rl && !values.database) {
      console.log("Hosted database: d1 (Cloudflare D1 SQLite) or postgres (Hyperdrive/PostgreSQL)");
    }
    const database = (values.database ??
      (rl ? await ask("Hosted database (d1/postgres)", "d1") : "d1")) as CreateOptions["database"];
    const options: CreateOptions = {
      source,
      target: resolve(target),
      ref: values.ref ?? "HEAD",
      name,
      brand,
      preset: selectedPreset,
      ...(payment ? { payment } : {}),
      tagline,
      install: !values["skip-install"],
      git: values.git ?? false,
      repo: values.repo,
      visibility: (values.visibility ?? "private") as CreateOptions["visibility"],
      deploy: values.deploy ?? false,
      subdomain: values.subdomain,
      accountId: values["account-id"] ?? process.env.CLOUDFLARE_ACCOUNT_ID,
      database,
      hyperdrive: values["hyperdrive-id"] ?? process.env.HYPERDRIVE_ID,
      dryRun: values["dry-run"] ?? false,
      resume: false,
    };
    if (rl && (options.repo || options.deploy)) {
      console.log(
        `Remote plan: ${options.repo ? `${options.visibility} GitHub repository ${options.repo}` : "no GitHub publication"}; ${options.deploy ? "Cloudflare deployment" : "no Cloudflare deployment"}.`,
      );
      if ((await ask("Execute these requested remote actions? (y/N)", "n")).toLowerCase() !== "y")
        throw new Error("Creation cancelled before any changes.");
    }
    createProject(options);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : "Project creation failed.");
  process.exitCode = 1;
} finally {
  rl?.close();
}
