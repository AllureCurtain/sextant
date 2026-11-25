#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { parseArgs, parseEnv } from "node:util";
import { configureGithub, enableGithubDeployment, planLaunch } from "./launch-config.ts";

const { values } = parseArgs({
  options: {
    target: { type: "string" },
    repo: { type: "string" },
    "saas-url": { type: "string" },
    "content-url": { type: "string" },
    "account-id": { type: "string" },
    "custom-domains": { type: "boolean" },
    "public-env": { type: "string" },
    write: { type: "boolean" },
    github: { type: "boolean" },
    "sync-secrets": { type: "boolean" },
    "enable-deploy": { type: "boolean" },
    help: { type: "boolean", short: "h" },
  },
});
if (values.help) {
  console.log(`Usage: pnpm project:launch --target PATH --repo OWNER/NAME --saas-url URL --content-url URL [options]
  Default          Preview only; no writes or provider calls
  --account-id ID  Selected Cloudflare account, or CLOUDFLARE_ACCOUNT_ID
  --custom-domains Add custom-domain routes locally; does not claim DNS or deploy
  --public-env PATH Read allowlisted public analytics build values from this file
  --write          Write reviewed local public origin/domain configuration
  --github         Configure GitHub origin/build variables; leave deploy disabled
  --sync-secrets   With --github: sync required deploy credentials from process env
  --enable-deploy  Separate final action: require clean committed main and matching GitHub configuration

Never uploads application runtime secrets. Does not deploy or trigger workflows.
See docs/LAUNCH-CONFIGURATION.md for scope and real-domain acceptance.`);
} else {
  try {
    if (!values.target || !values.repo || !values["saas-url"] || !values["content-url"])
      throw new Error("Provide target, repo, SaaS URL and content URL.");
    if (values["sync-secrets"] && !values.github)
      throw new Error("--sync-secrets requires --github.");
    if (values["enable-deploy"] && (values.github || values.write || values["sync-secrets"]))
      throw new Error("Enable deployment in a separate final command.");
    const target = resolve(values.target);
    if (lstatSync(target).isSymbolicLink()) throw new Error("Project root must not be a symlink.");
    const command = (tool: string, args: string[], input?: string) => {
      try {
        return execFileSync(tool, args, {
          cwd: target,
          input,
          encoding: "utf8",
          stdio: ["pipe", "pipe", "pipe"],
          env: { ...process.env, GIT_OPTIONAL_LOCKS: "0" },
        }).trim();
      } catch {
        throw new Error(
          `${tool} ${args[0]} failed; check authentication/permissions. Provider output is omitted to protect credentials.`,
        );
      }
    };
    if (realpathSync(command("git", ["rev-parse", "--show-toplevel"])) !== realpathSync(target))
      throw new Error("Use the independent project's Git root.");
    const read = (file: string) => {
      const path = resolve(target, file);
      if (!lstatSync(path).isFile() || lstatSync(path).isSymbolicLink())
        throw new Error("Expected regular project configuration files.");
      return readFileSync(path, "utf8");
    };
    const manifest = JSON.parse(read("sextant.project.json"));
    if (manifest.version !== 1 || !/^[a-f0-9]{32}$/.test(manifest.id) || !manifest.name)
      throw new Error("A generated project manifest is required.");
    const workflow = read(".github/workflows/ci.yml");
    if (!workflow.includes("vars.SEXTANT_DEPLOY_ENABLED == 'true'"))
      throw new Error(
        "The project's CI must include the explicit deployment gate before launch configuration.",
      );
    const saasText = read("apps/saas/wrangler.jsonc");
    const contentText = read("apps/content/wrangler.toml");
    const plan = planLaunch({
      repo: values.repo,
      originRemote: command("git", ["remote", "get-url", "origin"]),
      saasUrl: values["saas-url"],
      contentUrl: values["content-url"],
      saasText,
      contentText,
      customDomains: values["custom-domains"] ?? false,
      publicEnv: values["public-env"]
        ? Object.fromEntries(
            Object.entries(parseEnv(readFileSync(resolve(values["public-env"]), "utf8"))).filter(
              (entry): entry is [string, string] => entry[1] !== undefined,
            ),
          )
        : {},
      accountId: values["account-id"] ?? process.env.CLOUDFLARE_ACCOUNT_ID,
    });
    for (const name of Object.keys(plan.variables)) {
      if (!workflow.includes("${{ vars." + name + " }}"))
        throw new Error(
          `The product CI is missing the ${name} build input. Update its reviewed workflow before configuring GitHub.`,
        );
    }
    console.log(
      `Repository: ${plan.repo}\nWorkers: ${plan.saasName}, ${plan.contentName}\nSaaS: ${plan.saasUrl}\nContent: ${plan.contentUrl}\nDatabase: ${plan.database}\nPublic variable names: ${Object.keys(plan.variables).join(", ")}\nRequired deployment secret names: ${plan.secrets.join(", ")}`,
    );
    const gh = (args: string[], input?: string) => command("gh", args, input);
    if (values.write) {
      writeFileSync(resolve(target, "apps/saas/wrangler.jsonc"), plan.saasConfig);
      writeFileSync(resolve(target, "apps/content/wrangler.toml"), plan.contentConfig);
      console.log(
        "Public local configuration written; inspect the diff before committing. No domain was claimed.",
      );
    }
    if (values.github) {
      configureGithub(plan, gh, values["sync-secrets"] ? process.env : undefined);
      console.log(
        "GitHub variables configured. Deployment remains disabled; runtime Worker secrets are a separate step.",
      );
    }
    if (values["enable-deploy"]) {
      if (command("git", ["status", "--porcelain"]))
        throw new Error("A clean committed project is required to enable deployment.");
      if (saasText !== plan.saasConfig || contentText !== plan.contentConfig)
        throw new Error("Write and commit the reviewed origin/domain configuration first.");
      enableGithubDeployment(plan, gh, command("git", ["rev-parse", "HEAD"]));
      console.log(
        "Deployment gate enabled for future main pushes. No workflow was triggered; secret values/domain ownership still require hosted verification.",
      );
    }
    if (!values.write && !values.github && !values["enable-deploy"])
      console.log("Preview only: no local writes, GitHub calls, domains or secrets changed.");
  } catch (error) {
    console.error(error instanceof Error ? error.message : "Launch configuration failed.");
    process.exitCode = 1;
  }
}
