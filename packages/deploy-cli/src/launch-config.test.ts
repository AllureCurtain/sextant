import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { afterEach, expect, test } from "vitest";
import { parse as parseToml } from "smol-toml";
import {
  configureGithub,
  enableGithubDeployment,
  planLaunch,
  PUBLIC_BUILD_KEYS,
  type GithubCommand,
} from "./launch-config.js";
import { parseConfig } from "./setup.js";

const account = "a".repeat(32);
function inputs() {
  return {
    repo: "owner/product",
    originRemote: "git@github.com:owner/product.git",
    saasUrl: "https://app.product.test",
    contentUrl: "https://product.test",
    accountId: account,
    customDomains: true,
    saasText: JSON.stringify({
      name: "product-saas",
      account_id: account,
      vars: { DATABASE_PROVIDER: "d1", PUBLIC_SITE_URL: "https://old.test", KEEP: "yes" },
      d1_databases: [{ binding: "DB", database_id: "11111111-2222-4333-8444-555555555555" }],
      r2_buckets: [{ binding: "BUCKET", bucket_name: "owned-files" }],
      env: { staging: { name: "product-staging", routes: [] } },
    }),
    contentText: `name = "product-content"\naccount_id = "${account}"\n\n[env.staging]\nname = "product-content-staging"\n`,
  };
}
function github(plan = planLaunch(inputs())) {
  const calls: Array<{ args: string[]; input?: string }> = [];
  const vars: Record<string, string> = { EXISTING: "keep", SEXTANT_DEPLOY_ENABLED: "true" };
  const secrets = new Set<string>();
  let failVariable: string | undefined;
  const run: GithubCommand = (args, input) => {
    calls.push({ args, input });
    if (args[0] === "api")
      return JSON.stringify(
        args[1].endsWith("/commits/main")
          ? { sha: "a".repeat(40) }
          : { full_name: plan.repo, default_branch: "main", archived: false },
      );
    if (args[0] === "variable" && args[1] === "set") {
      if (args[2] === failVariable) throw new Error("Provider failure");
      vars[args[2]] = args[args.indexOf("--body") + 1];
      return "";
    }
    if (args[0] === "secret" && args[1] === "set") {
      secrets.add(args[2]);
      return "";
    }
    if (args[0] === "variable")
      return JSON.stringify(Object.entries(vars).map(([name, value]) => ({ name, value })));
    return JSON.stringify([...secrets].map((name) => ({ name })));
  };
  return {
    run,
    calls,
    vars,
    secrets,
    fail: (name: string) => {
      failVariable = name;
    },
  };
}

test("origin/domain planning preserves owned bindings, extra routes and named environments", () => {
  const input = inputs();
  const plan = planLaunch(input);
  const before = parseConfig(input.saasText);
  const after = parseConfig(plan.saasConfig);
  expect(after.d1_databases).toEqual(before.d1_databases);
  expect(after.r2_buckets).toEqual(before.r2_buckets);
  expect(after.env).toEqual(before.env);
  expect(after.vars).toMatchObject({ KEEP: "yes", PUBLIC_SITE_URL: input.saasUrl });
  expect(after.routes).toEqual([{ pattern: "app.product.test", custom_domain: true }]);
  const content = parseToml(plan.contentConfig);
  expect(content.env).toEqual(parseToml(input.contentText).env);
  expect(content.routes).toEqual([{ pattern: "product.test", custom_domain: true }]);
  const retry = planLaunch({
    ...input,
    saasText: plan.saasConfig,
    contentText: plan.contentConfig,
  });
  expect(retry.saasConfig).toBe(plan.saasConfig);
  expect(retry.contentConfig).toBe(plan.contentConfig);
});

test.each([
  "http://app.product.test",
  "https://app.product.test/path",
  "https://user:secret@app.product.test",
  "https://app.product.test?token=x",
  "https://*.product.test",
  "https://app.product.test:3000",
])("rejects invalid origin %s", (saasUrl) => {
  expect(() => planLaunch({ ...inputs(), saasUrl })).toThrow(/HTTPS/);
});
test("rejects wrong repositories, identical origins, accounts and placeholder resources", () => {
  expect(() => planLaunch({ ...inputs(), repo: "wrong/product" })).toThrow(/origin/);
  expect(() => planLaunch({ ...inputs(), saasUrl: inputs().contentUrl })).toThrow(/different/);
  expect(() => planLaunch({ ...inputs(), accountId: "b".repeat(32) })).toThrow(/account/);
  expect(() =>
    planLaunch({
      ...inputs(),
      saasText: inputs().saasText.replace(
        "11111111-2222-4333-8444-555555555555",
        "00000000-0000-4000-8000-000000000001",
      ),
    }),
  ).toThrow(/placeholder/);
});
test("public build values have an explicit allowlist and never accept application secrets", () => {
  const plan = planLaunch({
    ...inputs(),
    publicEnv: { VITE_BROWSER_ANALYTICS_PROVIDER: "google", VITE_GA_MEASUREMENT_ID: "G-TEST1234" },
  });
  expect(plan.variables.VITE_GA_MEASUREMENT_ID).toBe("G-TEST1234");
  expect(() => planLaunch({ ...inputs(), publicEnv: { STRIPE_SECRET_KEY: "sk_private" } })).toThrow(
    /Unsupported public/,
  );
  expect(() =>
    planLaunch({ ...inputs(), publicEnv: { VITE_BROWSER_ANALYTICS_PROVIDER: "unsupported" } }),
  ).toThrow(/Unknown/);
});
test("GitHub setup uploads only required secrets through stdin and keeps deployment disabled", () => {
  const plan = planLaunch(inputs());
  const remote = github(plan);
  configureGithub(plan, remote.run, {
    CLOUDFLARE_API_TOKEN: "private-token",
    CLOUDFLARE_ACCOUNT_ID: account,
    BETTER_AUTH_SECRET: "never-sync",
    STRIPE_SECRET_KEY: "never-sync",
  });
  expect(remote.calls[1].args).toEqual([
    "variable",
    "set",
    "SEXTANT_DEPLOY_ENABLED",
    "--repo",
    plan.repo,
    "--body",
    "false",
  ]);
  expect(remote.vars.SEXTANT_DEPLOY_ENABLED).toBe("false");
  expect(remote.vars.EXISTING).toBe("keep");
  expect([...remote.secrets]).toEqual(["CLOUDFLARE_API_TOKEN", "CLOUDFLARE_ACCOUNT_ID"]);
  expect(JSON.stringify(remote.calls.map(({ args }) => args))).not.toMatch(
    /private-token|never-sync/,
  );
  expect(remote.calls.find((call) => call.args[2] === "CLOUDFLARE_API_TOKEN")?.input).toBe(
    "private-token",
  );
});
test("partial GitHub failure leaves its gate disabled and retry preserves unrelated settings", () => {
  const plan = planLaunch(inputs());
  const remote = github(plan);
  remote.fail("CONTENT_SITE_URL");
  expect(() => configureGithub(plan, remote.run)).toThrow(/failure/);
  expect(remote.vars.SEXTANT_DEPLOY_ENABLED).toBe("false");
  remote.fail("");
  configureGithub(plan, remote.run);
  expect(remote.vars.EXISTING).toBe("keep");
  expect(remote.vars.CONTENT_SITE_URL).toBe(plan.contentUrl);
});
test("PostgreSQL requires a private TLS migration credential and never prints invalid values", () => {
  const input = inputs();
  const saas = parseConfig(input.saasText);
  saas.vars = { DATABASE_PROVIDER: "postgres" };
  saas.hyperdrive = [{ binding: "HYPERDRIVE", id: "b".repeat(32) }];
  const plan = planLaunch({ ...input, saasText: JSON.stringify(saas) });
  const remote = github(plan);
  const credentials = { CLOUDFLARE_API_TOKEN: "private-token", CLOUDFLARE_ACCOUNT_ID: account };
  expect(() => configureGithub(plan, remote.run, credentials)).toThrow(/DATABASE_MIGRATION_URL/);
  expect(() =>
    configureGithub(plan, remote.run, {
      ...credentials,
      DATABASE_MIGRATION_URL: "private password",
    }),
  ).toThrow("Invalid PostgreSQL migration URL; its private value was omitted.");
  configureGithub(plan, remote.run, {
    ...credentials,
    DATABASE_MIGRATION_URL: "postgresql://user:private@db.example.test/app?sslmode=require",
  });
  expect(remote.secrets.has("DATABASE_MIGRATION_URL")).toBe(true);
});
test("deployment enable requires matching main, variables and secret names", () => {
  const plan = planLaunch(inputs());
  const remote = github(plan);
  configureGithub(plan, remote.run);
  expect(() => enableGithubDeployment(plan, remote.run, "c".repeat(40))).toThrow(/Commit\/push/);
  expect(() => enableGithubDeployment(plan, remote.run, "a".repeat(40))).toThrow(/secret names/);
  plan.secrets.forEach((name) => remote.secrets.add(name));
  enableGithubDeployment(plan, remote.run, "a".repeat(40));
  expect(remote.vars.SEXTANT_DEPLOY_ENABLED).toBe("true");
  expect(remote.calls.some((call) => call.args[0] === "workflow")).toBe(false);
});
test("mismatched GitHub identity is rejected before remote mutation", () => {
  const plan = planLaunch(inputs());
  let calls = 0;
  expect(() =>
    configureGithub(plan, () => {
      calls++;
      return JSON.stringify({ full_name: "other/repo", default_branch: "main" });
    }),
  ).toThrow(/identity/);
  expect(calls).toBe(1);
});
test("CI passes every allowed public build variable to its app build", () => {
  const ci = readFileSync(
    resolve(import.meta.dirname, "../../../.github/workflows/ci.yml"),
    "utf8",
  );
  for (const key of PUBLIC_BUILD_KEYS) expect(ci).toContain(key + ": ${{ vars." + key + " }}");
});

const roots: string[] = [];
afterEach(() => roots.splice(0).forEach((path) => rmSync(path, { recursive: true, force: true })));
test("actual CLI defaults to preview and explicit local write changes only reviewed configuration", () => {
  const root = mkdtempSync(resolve(tmpdir(), "sextant-launch-test-"));
  roots.push(root);
  const input = inputs();
  const files = {
    "sextant.project.json": JSON.stringify({ version: 1, id: "c".repeat(32), name: "product" }),
    ".github/workflows/ci.yml":
      "if: vars.SEXTANT_DEPLOY_ENABLED == 'true'\n# ${{ vars.SAAS_SITE_URL }} ${{ vars.CONTENT_SITE_URL }}\n",
    "apps/saas/wrangler.jsonc": input.saasText,
    "apps/content/wrangler.toml": input.contentText,
  };
  for (const [name, value] of Object.entries(files)) {
    mkdirSync(dirname(resolve(root, name)), { recursive: true });
    writeFileSync(resolve(root, name), value);
  }
  execFileSync("git", ["init", "-b", "main"], { cwd: root, stdio: "pipe" });
  execFileSync("git", ["remote", "add", "origin", input.originRemote], {
    cwd: root,
    stdio: "pipe",
  });
  const args = [
    resolve(import.meta.dirname, "launch.ts"),
    "--target",
    root,
    "--repo",
    input.repo,
    "--saas-url",
    input.saasUrl,
    "--content-url",
    input.contentUrl,
    "--custom-domains",
    "--account-id",
    account,
  ];
  const preview = execFileSync(process.execPath, args, { encoding: "utf8" });
  expect(preview).toContain("Preview only");
  for (const [name, value] of Object.entries(files))
    expect(readFileSync(resolve(root, name), "utf8")).toBe(value);
  execFileSync(process.execPath, [...args, "--write"], { encoding: "utf8" });
  expect(
    parseConfig(readFileSync(resolve(root, "apps/saas/wrangler.jsonc"), "utf8")).routes,
  ).toEqual([{ pattern: "app.product.test", custom_domain: true }]);
  expect(readFileSync(resolve(root, "sextant.project.json"), "utf8")).toBe(
    files["sextant.project.json"],
  );
});

test("failed final gate verification rolls back to disabled", () => {
  const plan = planLaunch(inputs());
  const remote = github(plan);
  configureGithub(plan, remote.run);
  plan.secrets.forEach((name) => remote.secrets.add(name));
  let enabled = false;
  const run: GithubCommand = (args, input) => {
    if (args[0] === "variable" && args[1] === "list" && enabled)
      throw new Error("Temporary read failure");
    const result = remote.run(args, input);
    if (args[0] === "variable" && args[1] === "set" && args[2] === "SEXTANT_DEPLOY_ENABLED")
      enabled = args.at(-1) === "true";
    return result;
  };
  expect(() => enableGithubDeployment(plan, run, "a".repeat(40))).toThrow(/disabled again/);
  expect(remote.vars.SEXTANT_DEPLOY_ENABLED).toBe("false");
});

test("public provider options require their corresponding validated identifiers", () => {
  expect(() =>
    planLaunch({ ...inputs(), publicEnv: { PUBLIC_BROWSER_ANALYTICS_PROVIDER: "google" } }),
  ).toThrow(/GA_MEASUREMENT_ID/);
  expect(() =>
    planLaunch({ ...inputs(), publicEnv: { VITE_GA_MEASUREMENT_ID: "private-value" } }),
  ).toThrow(/identifier/);
  expect(() =>
    planLaunch({
      ...inputs(),
      publicEnv: { PUBLIC_PLAUSIBLE_SCRIPT_URL: "https://user:password@stats.test/pa.js" },
    }),
  ).toThrow(/HTTPS/);
});

test("supports PostHog public build keys and validates tokens and origins", () => {
  const plan = planLaunch({
    ...inputs(),
    publicEnv: {
      PUBLIC_BROWSER_ANALYTICS_PROVIDER: "posthog",
      PUBLIC_POSTHOG_PROJECT_TOKEN: "phc_valid_content_token_1234",
      PUBLIC_POSTHOG_HOST: "https://us.i.posthog.test",
      PUBLIC_POSTHOG_HANDOFF_ORIGIN: "https://app.product.test",
      VITE_BROWSER_ANALYTICS_PROVIDER: "posthog",
      VITE_POSTHOG_PROJECT_TOKEN: "phc_valid_saas_token_5678",
      VITE_POSTHOG_HOST: "https://eu.i.posthog.test",
    },
  });
  expect(plan.variables.PUBLIC_BROWSER_ANALYTICS_PROVIDER).toBe("posthog");
  expect(plan.variables.PUBLIC_POSTHOG_PROJECT_TOKEN).toBe("phc_valid_content_token_1234");
  expect(plan.variables.PUBLIC_POSTHOG_HOST).toBe("https://us.i.posthog.test");
  expect(plan.variables.PUBLIC_POSTHOG_HANDOFF_ORIGIN).toBe("https://app.product.test");
  expect(plan.variables.VITE_POSTHOG_PROJECT_TOKEN).toBe("phc_valid_saas_token_5678");
  expect(plan.variables.VITE_POSTHOG_HOST).toBe("https://eu.i.posthog.test");

  expect(() =>
    planLaunch({ ...inputs(), publicEnv: { PUBLIC_BROWSER_ANALYTICS_PROVIDER: "posthog" } }),
  ).toThrow(/POSTHOG_PROJECT_TOKEN/);
  expect(() =>
    planLaunch({
      ...inputs(),
      publicEnv: {
        PUBLIC_BROWSER_ANALYTICS_PROVIDER: "posthog",
        PUBLIC_POSTHOG_PROJECT_TOKEN: "invalid_token",
      },
    }),
  ).toThrow(/identifier/);
  expect(() =>
    planLaunch({
      ...inputs(),
      publicEnv: {
        PUBLIC_BROWSER_ANALYTICS_PROVIDER: "posthog",
        PUBLIC_POSTHOG_PROJECT_TOKEN: "phc_valid_token_1234",
        PUBLIC_POSTHOG_HOST: "http://us.i.posthog.test",
      },
    }),
  ).toThrow(/HTTPS/);
  expect(() =>
    planLaunch({
      ...inputs(),
      publicEnv: {
        PUBLIC_BROWSER_ANALYTICS_PROVIDER: "posthog",
        PUBLIC_POSTHOG_PROJECT_TOKEN: "phc_valid_token_1234",
        PUBLIC_POSTHOG_HANDOFF_ORIGIN: "https://app.product.test/handoff",
      },
    }),
  ).toThrow(/HTTPS/);
});
