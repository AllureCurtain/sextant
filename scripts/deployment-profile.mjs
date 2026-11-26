const object = (value, keys, label) => {
  if (
    !value ||
    typeof value !== "object" ||
    Array.isArray(value) ||
    Object.keys(value).some((key) => !keys.includes(key))
  )
    throw new Error(`Invalid ${label} fields`);
  return value;
};
const bool = (value, label) => {
  if (typeof value !== "boolean") throw new Error(`Expected boolean ${label}`);
  return value;
};
export function cronSchedule(value) {
  if (typeof value !== "string") throw new Error("Invalid Cron schedule");
  const fields = value.trim().split(/\s+/);
  const ranges = [
    [0, 59],
    [0, 23],
    [1, 31],
    [1, 12],
    [0, 6],
  ];
  if (fields.length !== 5) throw new Error("Cron needs five numeric UTC fields");
  fields.forEach((field, index) => {
    const [min, max] = ranges[index];
    for (const part of field.split(",")) {
      const match = /^(\*|\d+(?:-\d+)?)(?:\/(\d+))?$/.exec(part);
      if (!match) throw new Error("Invalid Cron field");
      const range = match[1] === "*" ? [min, max] : match[1].split("-").map(Number);
      if (
        range.some((v) => v < min || v > max) ||
        (range.length === 2 && range[0] > range[1]) ||
        (match[2] && (Number(match[2]) < 1 || Number(match[2]) > max - min + 1))
      )
        throw new Error("Cron field outside supported range");
    }
  });
  return fields.join(" ");
}
function origin(value, optional = false) {
  if (optional && value === null) return null;
  try {
    const parsed = new URL(value);
    if (
      parsed.protocol !== "https:" ||
      parsed.username ||
      parsed.password ||
      parsed.origin !== value ||
      parsed.port
    )
      throw new Error();
    return parsed.origin;
  } catch {
    throw new Error("Deployment origins must be HTTPS origins without paths or credentials");
  }
}
/** Public JSON only: credentials are referenced by environment variable name. */
export function deploymentProfile(input) {
  const p = object(
    input,
    [
      "version",
      "name",
      "environment",
      "database",
      "origins",
      "services",
      "resources",
      "cron",
      "secretEnv",
    ],
    "deployment profile",
  );
  if (p.version !== 1 || typeof p.name !== "string" || !/^[a-z0-9][a-z0-9-]{0,43}$/.test(p.name))
    throw new Error("Invalid deployment profile version or name");
  if (
    !["staging", "production"].includes(p.environment) ||
    !["d1", "postgres"].includes(p.database)
  )
    throw new Error("Invalid environment or database");
  if (
    !p.name.endsWith(`-${p.environment}`) &&
    !(p.environment === "staging" && p.name.endsWith("-staging-postgres"))
  )
    throw new Error("Profile name must end with its environment to isolate Worker identities");
  const urls = object(p.origins, ["saas", "content"], "origins");
  const services = object(p.services, ["payments", "email", "google"], "services");
  bool(services.payments, "payments");
  if (services.google !== "preserve") bool(services.google, "google");
  if (!["test", "resend", "cloudflare"].includes(services.email))
    throw new Error("Invalid email provider");
  if (p.environment === "production" && services.email === "test")
    throw new Error("Production requires a real transactional email provider");
  const resources = object(p.resources, ["files", "kv", "jobs", "ai"], "resources");
  for (const key of ["files", "kv", "jobs", "ai"]) bool(resources[key], key);
  const cron = object(p.cron, ["enabled", "schedule"], "Cron");
  bool(cron.enabled, "Cron enabled");
  const schedule = cronSchedule(cron.schedule);
  if (cron.enabled && !resources.jobs) throw new Error("Cron recovery requires jobs");
  if (resources.ai && (!resources.jobs || !resources.files))
    throw new Error("Saved AI tasks require jobs and files");
  const secretEnv = p.secretEnv ?? {};
  if (
    !secretEnv ||
    typeof secretEnv !== "object" ||
    Array.isArray(secretEnv) ||
    Object.entries(secretEnv).some(
      ([k, v]) =>
        !/^[A-Z][A-Z0-9_]*$/.test(k) || typeof v !== "string" || !/^[A-Z][A-Z0-9_]*$/.test(v),
    )
  )
    throw new Error("secretEnv must map variable names, never credential values");
  return {
    version: 1,
    name: p.name,
    environment: p.environment,
    database: p.database,
    origins: { saas: origin(urls.saas), content: origin(urls.content, true) },
    services: { ...services },
    resources: { ...resources },
    cron: { enabled: cron.enabled, schedule },
    secretEnv: { ...secretEnv },
  };
}
export function profileVariables(profile) {
  return {
    APP_ENV: profile.environment,
    DATABASE_PROVIDER: profile.database,
    NO_INDEX: String(profile.environment !== "production"),
    PUBLIC_SITE_URL: profile.origins.saas,
    EMAIL_PROVIDER: profile.services.email,
    REQUIRE_EMAIL_VERIFICATION: String(profile.services.email !== "test"),
    ...(profile.services.google === "preserve"
      ? {}
      : { AUTH_GOOGLE_ENABLED: String(profile.services.google) }),
    PAYMENT_PROVIDER: profile.services.payments ? "stripe" : "none",
    STRIPE_MODE: "test",
  };
}
/** Select only enabled-service keys; omitted values already installed are retained. */
export function profileSecrets(profile, env, existing, priceVariables) {
  const required = ["BETTER_AUTH_SECRET"];
  const optional = ["OPS_TOKEN"];
  if (profile.services.payments) {
    required.push("STRIPE_SECRET_KEY", "STRIPE_WEBHOOK_SECRET");
    optional.push(...priceVariables);
  }
  if (profile.services.google === true) required.push("GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET");
  if (profile.services.email !== "test") required.push("EMAIL_FROM");
  if (profile.services.email === "resend") required.push("RESEND_API_KEY");
  if (profile.environment === "staging" && profile.services.email === "resend")
    required.push("EMAIL_TEST_RECIPIENT");
  const selected = [...required, ...optional];
  const allowed = new Set([
    "BETTER_AUTH_SECRET",
    "OPS_TOKEN",
    "STRIPE_SECRET_KEY",
    "STRIPE_WEBHOOK_SECRET",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "EMAIL_FROM",
    "RESEND_API_KEY",
    "EMAIL_TEST_RECIPIENT",
    ...priceVariables,
  ]);
  if (Object.keys(profile.secretEnv).some((key) => !allowed.has(key)))
    throw new Error("Unknown profile secret mapping");
  const secrets = {};
  for (const key of selected) {
    const value = env[profile.secretEnv[key] ?? key];
    if (typeof value === "string" && value.trim()) secrets[key] = value;
  }
  const present = (key) => Boolean(secrets[key] || existing.includes(key));
  for (const key of required)
    if (!present(key)) throw new Error(`Missing enabled-service credential: ${key}`);
  if (profile.services.payments && !priceVariables.some(present))
    throw new Error("Configure at least one active catalog price");
  if (secrets.STRIPE_SECRET_KEY && !/^(sk|rk)_test_/.test(secrets.STRIPE_SECRET_KEY))
    throw new Error(
      "Profile tooling requires Stripe test credentials; live activation uses PAYMENT-MODES.md",
    );
  if (secrets.BETTER_AUTH_SECRET && secrets.BETTER_AUTH_SECRET.length < 32)
    throw new Error("Auth secret needs at least 32 characters");
  if (secrets.OPS_TOKEN && secrets.OPS_TOKEN.length < 32)
    throw new Error("Monitor token needs at least 32 characters");
  if (secrets.GOOGLE_CLIENT_ID && !secrets.GOOGLE_CLIENT_ID.endsWith(".apps.googleusercontent.com"))
    throw new Error("Invalid Google client id");
  return secrets;
}

/** Old generated configs are not authorization to restore a hosted schedule. */
export function legacyControls(prior) {
  const crons = prior?.triggers?.crons ?? [];
  if (!Array.isArray(crons) || crons.length > 1)
    throw new Error("Review existing Cron schedules in an explicit profile");
  return {
    google:
      prior?.vars?.AUTH_GOOGLE_ENABLED === "true"
        ? true
        : prior?.vars?.AUTH_GOOGLE_ENABLED === "false"
          ? false
          : "preserve",
    cron: { enabled: false, schedule: crons[0] ?? "*/5 * * * *" },
  };
}
