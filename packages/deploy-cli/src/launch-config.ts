import { applyEdits, modify } from "jsonc-parser";
import { parse as parseToml } from "smol-toml";
import { parseConfig } from "./setup.ts";

export const PUBLIC_BUILD_KEYS = [
  ...["PUBLIC", "VITE"].flatMap((prefix) =>
    [
      "BROWSER_ANALYTICS_PROVIDER",
      "CF_ANALYTICS_TOKEN",
      "GA_MEASUREMENT_ID",
      "UMAMI_WEBSITE_ID",
      "UMAMI_SCRIPT_URL",
      "PLAUSIBLE_SCRIPT_URL",
      "CLARITY_PROJECT_ID",
      "POSTHOG_PROJECT_TOKEN",
      "POSTHOG_HOST",
    ].map((key) => `${prefix}_${key}`),
  ),
  "PUBLIC_POSTHOG_HANDOFF_ORIGIN",
];
export interface LaunchPlan {
  repo: string;
  saasUrl: string;
  contentUrl: string;
  saasName: string;
  contentName: string;
  database: "d1" | "postgres";
  accountId: string;
  variables: Record<string, string>;
  secrets: string[];
  saasConfig: string;
  contentConfig: string;
}

export function launchOrigin(value: string): string {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Provide an HTTPS origin with no path, query, hash or credentials.");
  }
  if (
    url.protocol !== "https:" ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash ||
    url.port ||
    !url.hostname.includes(".") ||
    url.hostname.includes("*") ||
    url.hostname.endsWith(".")
  ) {
    throw new Error("Provide an HTTPS origin with no path, query, hash, port or credentials.");
  }
  return url.origin;
}
function array(value: unknown): Array<Record<string, unknown>> {
  if (
    !Array.isArray(value) ||
    value.some((row) => !row || typeof row !== "object" || Array.isArray(row))
  )
    throw new Error("Invalid Wrangler binding/route list.");
  return value as Array<Record<string, unknown>>;
}
function publicVariables(values: Record<string, string>) {
  for (const [key, value] of Object.entries(values)) {
    if (!PUBLIC_BUILD_KEYS.includes(key))
      throw new Error(
        `Unsupported public build key: ${key}. Do not mix runtime secrets into the public file.`,
      );
    if (value.length > 2048 || /[\r\n\0]/.test(value))
      throw new Error(`Invalid public value: ${key}`);
    const suffix = key.replace(/^(PUBLIC|VITE)_/, "");
    const patterns: Record<string, RegExp> = {
      CF_ANALYTICS_TOKEN: /^[a-f0-9]{32}$/i,
      GA_MEASUREMENT_ID: /^G-[A-Z0-9]{4,32}$/,
      UMAMI_WEBSITE_ID: /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i,
      CLARITY_PROJECT_ID: /^[a-z0-9]{4,32}$/,
      POSTHOG_PROJECT_TOKEN: /^phc_[a-zA-Z0-9_-]{8,200}$/,
    };
    if (value && patterns[suffix] && !patterns[suffix].test(value))
      throw new Error(`Invalid public analytics identifier: ${key}`);
    if (value && (suffix === "POSTHOG_HOST" || suffix === "POSTHOG_HANDOFF_ORIGIN")) {
      launchOrigin(value);
    }
    if (value && suffix.endsWith("SCRIPT_URL")) {
      let url: URL;
      try {
        url = new URL(value);
      } catch {
        throw new Error(`Invalid HTTPS public script URL: ${key}`);
      }
      if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash)
        throw new Error(`Invalid HTTPS public script URL: ${key}`);
    }
    if (
      key.endsWith("_PROVIDER") &&
      !["", "none", "cloudflare", "google", "umami", "plausible", "clarity", "posthog"].includes(
        value,
      )
    )
      throw new Error(`Unknown browser analytics provider: ${key}`);
  }
  for (const prefix of ["PUBLIC", "VITE"]) {
    const provider = values[`${prefix}_BROWSER_ANALYTICS_PROVIDER`];
    const required: Record<string, string> = {
      cloudflare: "CF_ANALYTICS_TOKEN",
      google: "GA_MEASUREMENT_ID",
      umami: "UMAMI_WEBSITE_ID",
      plausible: "PLAUSIBLE_SCRIPT_URL",
      clarity: "CLARITY_PROJECT_ID",
      posthog: "POSTHOG_PROJECT_TOKEN",
    };
    if (provider && required[provider] && !values[`${prefix}_${required[provider]}`])
      throw new Error(
        `Include ${prefix}_${required[provider]} in the public configuration for ${provider}.`,
      );
  }
  return values;
}
function addDomain(routes: unknown, host: string) {
  const current = routes === undefined ? [] : array(routes);
  const matching = current.filter((route) => route.pattern === host);
  if (matching.some((route) => route.custom_domain !== true))
    throw new Error("The requested hostname already has a non-custom route; review it manually.");
  return matching.length ? current : [...current, { pattern: host, custom_domain: true }];
}
export function planLaunch(input: {
  repo: string;
  originRemote: string;
  saasUrl: string;
  contentUrl: string;
  saasText: string;
  contentText: string;
  customDomains: boolean;
  publicEnv?: Record<string, string>;
  accountId?: string;
}): LaunchPlan {
  if (!/^[a-zA-Z0-9][\w-]*\/[a-zA-Z0-9][\w.-]*$/.test(input.repo))
    throw new Error("Use --repo owner/name.");
  const remote = input.originRemote.replace(/\.git$/, "");
  if (
    ![
      `https://github.com/${input.repo}`,
      `git@github.com:${input.repo}`,
      `ssh://git@github.com/${input.repo}`,
    ].some((value) => value.toLowerCase() === remote.toLowerCase())
  )
    throw new Error("Requested repository does not match the project's GitHub origin.");
  const saasUrl = launchOrigin(input.saasUrl);
  const contentUrl = launchOrigin(input.contentUrl);
  if (saasUrl === contentUrl) throw new Error("SaaS and content require different origins.");
  const saas = parseConfig(input.saasText);
  const content = parseToml(input.contentText);
  if (
    typeof saas.name !== "string" ||
    typeof content.name !== "string" ||
    saas.name === content.name
  )
    throw new Error("Expected distinct existing Worker names.");
  const vars = (saas.vars ?? {}) as Record<string, unknown>;
  const database = vars.DATABASE_PROVIDER ?? "d1";
  if (database !== "d1" && database !== "postgres")
    throw new Error("Unsupported deployment database.");
  const accountId = input.accountId ?? (typeof saas.account_id === "string" ? saas.account_id : "");
  if (!/^[a-f0-9]{32}$/i.test(accountId))
    throw new Error("Provide the selected Cloudflare account ID after deploy:setup.");
  for (const config of [saas, content])
    if (config.account_id && config.account_id !== accountId)
      throw new Error("Cloudflare account does not match existing deployment configuration.");
  const bindings = array(database === "d1" ? saas.d1_databases : saas.hyperdrive);
  const selected = bindings.filter(
    (row) => row.binding === (database === "d1" ? "DB" : "HYPERDRIVE"),
  );
  if (selected.length !== 1)
    throw new Error(
      "Run deploy:setup first; the selected database binding is missing or ambiguous.",
    );
  const rawBindingId = selected[0][database === "d1" ? "database_id" : "id"];
  const bindingId = typeof rawBindingId === "string" ? rawBindingId : "";
  if (
    !(
      database === "d1" ? /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i : /^[a-f0-9]{32}$/i
    ).test(bindingId) ||
    /^0+(?:-0+)*$/.test(bindingId) ||
    bindingId === "00000000-0000-4000-8000-000000000001"
  )
    throw new Error(
      "Replace placeholder database bindings through deploy:setup before launch configuration.",
    );
  let saasConfig = applyEdits(
    input.saasText,
    modify(input.saasText, ["vars", "PUBLIC_SITE_URL"], saasUrl, {
      formattingOptions: { insertSpaces: true, tabSize: 2 },
    }),
  );
  let contentConfig = input.contentText;
  if (input.customDomains) {
    const saasHost = new URL(saasUrl).hostname;
    const contentHost = new URL(contentUrl).hostname;
    if ([saasHost, contentHost].some((host) => host.endsWith(".workers.dev")))
      throw new Error("workers.dev addresses are not custom domains.");
    saasConfig = applyEdits(
      saasConfig,
      modify(saasConfig, ["routes"], addDomain(saas.routes, saasHost), {
        formattingOptions: { insertSpaces: true, tabSize: 2 },
      }),
    );
    const routes = addDomain(content.routes, contentHost);
    if (routes.length !== (content.routes === undefined ? 0 : array(content.routes).length)) {
      // Appending a root array-of-tables leaves named environments untouched.
      if (content.routes !== undefined && !/^\s*\[\[routes\]\]/m.test(contentConfig))
        throw new Error(
          "Content inline routes need manual conversion to [[routes]] before adding a domain.",
        );
      contentConfig += `\n[[routes]]\npattern = ${JSON.stringify(contentHost)}\ncustom_domain = true\n`;
      parseToml(contentConfig);
    }
  }
  return {
    repo: input.repo,
    saasUrl,
    contentUrl,
    saasName: saas.name,
    contentName: content.name,
    database,
    accountId,
    saasConfig,
    contentConfig,
    variables: {
      SAAS_SITE_URL: saasUrl,
      CONTENT_SITE_URL: contentUrl,
      ...publicVariables(input.publicEnv ?? {}),
    },
    secrets: [
      "CLOUDFLARE_API_TOKEN",
      "CLOUDFLARE_ACCOUNT_ID",
      ...(database === "postgres" ? ["DATABASE_MIGRATION_URL"] : []),
    ],
  };
}
export type GithubCommand = (args: string[], input?: string) => string;
function object(raw: string): Record<string, unknown> {
  return JSON.parse(raw) as Record<string, unknown>;
}
function remoteIdentity(plan: LaunchPlan, run: GithubCommand) {
  const repo = object(run(["api", `repos/${plan.repo}`]));
  if (
    typeof repo.full_name !== "string" ||
    repo.full_name.toLowerCase() !== plan.repo.toLowerCase() ||
    repo.default_branch !== "main" ||
    repo.archived
  )
    throw new Error(
      "GitHub repository identity/default branch is not the expected active main project.",
    );
}
function remoteVariables(plan: LaunchPlan, run: GithubCommand): Record<string, string> {
  return Object.fromEntries(
    (
      JSON.parse(run(["variable", "list", "--repo", plan.repo, "--json", "name,value"])) as Array<{
        name: string;
        value: string;
      }>
    ).map((row) => [row.name, row.value]),
  );
}
export function configureGithub(
  plan: LaunchPlan,
  run: GithubCommand,
  credentials?: Record<string, string | undefined>,
) {
  if (credentials) {
    for (const key of plan.secrets)
      if (!credentials[key]?.trim())
        throw new Error(`Missing required deployment credential: ${key}`);
    if (credentials.CLOUDFLARE_ACCOUNT_ID !== plan.accountId)
      throw new Error("Credential account ID does not match the reviewed configuration.");
    if (plan.database === "postgres") {
      let url: URL;
      try {
        url = new URL(credentials.DATABASE_MIGRATION_URL!);
      } catch {
        throw new Error("Invalid PostgreSQL migration URL; its private value was omitted.");
      }
      if (
        !["postgres:", "postgresql:"].includes(url.protocol) ||
        !["require", "verify-full"].includes(url.searchParams.get("sslmode") ?? "")
      )
        throw new Error("PostgreSQL migration credentials require sslmode=require or verify-full.");
    }
  }
  remoteIdentity(plan, run);
  // Never enable deployment while credentials/variables are only partly configured.
  run(["variable", "set", "SEXTANT_DEPLOY_ENABLED", "--repo", plan.repo, "--body", "false"]);
  for (const [name, value] of Object.entries(plan.variables))
    run(["variable", "set", name, "--repo", plan.repo, "--body", value]);
  if (credentials)
    for (const name of plan.secrets)
      run(["secret", "set", name, "--repo", plan.repo], credentials[name]);
  const actual = remoteVariables(plan, run);
  if (
    Object.entries(plan.variables).some(([name, value]) => actual[name] !== value) ||
    actual.SEXTANT_DEPLOY_ENABLED !== "false"
  )
    throw new Error("GitHub variable verification failed; deployment must stay disabled.");
}
export function enableGithubDeployment(plan: LaunchPlan, run: GithubCommand, productHead: string) {
  remoteIdentity(plan, run);
  const remote = object(run(["api", `repos/${plan.repo}/commits/main`]));
  if (remote.sha !== productHead)
    throw new Error("Commit/push the reviewed configuration to main before enabling deployment.");
  const actual = remoteVariables(plan, run);
  if (Object.entries(plan.variables).some(([name, value]) => actual[name] !== value))
    throw new Error("GitHub variables do not match the reviewed launch configuration.");
  const names = new Set(
    (
      JSON.parse(run(["secret", "list", "--repo", plan.repo, "--json", "name"])) as Array<{
        name: string;
      }>
    ).map((row) => row.name),
  );
  if (plan.secrets.some((name) => !names.has(name)))
    throw new Error("Required GitHub deployment secret names are missing.");
  try {
    run(["variable", "set", "SEXTANT_DEPLOY_ENABLED", "--repo", plan.repo, "--body", "true"]);
    if (remoteVariables(plan, run).SEXTANT_DEPLOY_ENABLED !== "true")
      throw new Error("Could not verify the deployment gate.");
  } catch {
    try {
      run(["variable", "set", "SEXTANT_DEPLOY_ENABLED", "--repo", plan.repo, "--body", "false"]);
    } catch {
      throw new Error(
        "Gate verification and rollback failed. Check SEXTANT_DEPLOY_ENABLED in GitHub before any main push.",
      );
    }
    throw new Error("Deployment gate verification failed; it was disabled again.");
  }
}
