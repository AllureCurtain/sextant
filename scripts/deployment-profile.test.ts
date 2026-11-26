import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import {
  cronSchedule,
  deploymentProfile,
  profileSecrets,
  profileVariables,
  legacyControls,
} from "./deployment-profile.mjs";
const sample = JSON.parse(
  readFileSync(new URL("../deploy/staging.example.json", import.meta.url), "utf8"),
);
const auth = "fixture-auth-secret-with-at-least-thirty-two-characters";

test("an auth-only profile needs no payment, Google, file or queue service", () => {
  const profile = deploymentProfile(sample);
  expect(
    profileSecrets(
      profile,
      { STAGING_BETTER_AUTH_SECRET: auth, STRIPE_SECRET_KEY: "sk_live_unselected" },
      [],
      ["STRIPE_PRICE_ID"],
    ),
  ).toEqual({ BETTER_AUTH_SECRET: auth });
  expect(profileVariables(profile)).toMatchObject({
    PAYMENT_PROVIDER: "none",
    EMAIL_PROVIDER: "test",
    AUTH_GOOGLE_ENABLED: "false",
  });
  expect(profile.cron.enabled).toBe(false);
});
test("saved profiles round-trip and combined Google/email preserve omitted installed secrets", () => {
  const profile = deploymentProfile({
    ...sample,
    services: { payments: false, google: true, email: "resend" },
  });
  const names = [
    "BETTER_AUTH_SECRET",
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "RESEND_API_KEY",
    "EMAIL_FROM",
    "EMAIL_TEST_RECIPIENT",
  ];
  const resumed = deploymentProfile(JSON.parse(JSON.stringify(profile)));
  expect(resumed).toEqual(profile);
  expect(profileSecrets(resumed, {}, names, [])).toEqual({});
  expect(profileVariables(resumed)).toMatchObject({
    EMAIL_PROVIDER: "resend",
    AUTH_GOOGLE_ENABLED: "true",
  });
  expect(() =>
    profileSecrets(
      resumed,
      {},
      names.filter((n) => n !== "GOOGLE_CLIENT_SECRET"),
      [],
    ),
  ).toThrow("GOOGLE_CLIENT_SECRET");
  const disabled = deploymentProfile({
    ...resumed,
    services: { ...resumed.services, google: false },
  });
  expect(profileSecrets(disabled, { GOOGLE_CLIENT_SECRET: "must-not-send" }, names, [])).toEqual(
    {},
  );
  expect(profileVariables(disabled).AUTH_GOOGLE_ENABLED).toBe("false");
});
test("payment credentials are selected by catalog and only when enabled", () => {
  const profile = deploymentProfile({
    ...sample,
    services: { ...sample.services, payments: true },
  });
  const names = [
    "BETTER_AUTH_SECRET",
    "STRIPE_SECRET_KEY",
    "STRIPE_WEBHOOK_SECRET",
    "STRIPE_STUDIO_YEARLY_PRICE_ID",
  ];
  expect(profileSecrets(profile, {}, names, ["STRIPE_STUDIO_YEARLY_PRICE_ID"])).toEqual({});
  expect(() => profileSecrets(profile, {}, names, ["STRIPE_MISSING_PRICE_ID"])).toThrow(
    "catalog price",
  );
  expect(() =>
    profileSecrets(profile, { STRIPE_SECRET_KEY: "sk_live_wrong" }, names, [
      "STRIPE_STUDIO_YEARLY_PRICE_ID",
    ]),
  ).toThrow("test credentials");
  expect(() =>
    profileSecrets({ ...profile, secretEnv: { UNKNOWN: "VALUE" } }, {}, names, []),
  ).toThrow("Unknown profile secret");
});
test("bad public configuration fails before resource or credential work", () => {
  for (const patch of [
    { name: "../other" },
    { origins: { saas: "https://user:secret@example.com", content: null } },
    { origins: { saas: "https://example.com/path", content: null } },
    { resources: { ...sample.resources, jobs: "false" } },
    {
      cron: { enabled: true, schedule: "0 * * * *" },
      resources: { ...sample.resources, jobs: false },
    },
    { resources: { ...sample.resources, ai: true, files: false } },
    { secretEnv: { BETTER_AUTH_SECRET: "secret-value-not-an-env-name" } },
    { unknown: "typo" },
  ])
    expect(() => deploymentProfile({ ...sample, ...patch })).toThrow();
  for (const invalid of [
    "60 * * * *",
    "0 24 * * *",
    "*/0 * * * *",
    "0 * * *",
    "0 0 0 * *",
    "0 0 * 13 *",
    "0 0 * * 7",
    "*/90 * * * *",
    "20-1 * * * *",
  ])
    expect(() => cronSchedule(invalid)).toThrow();
  expect(cronSchedule("0,30 8-18/2 * * 1-5")).toBe("0,30 8-18/2 * * 1-5");
});

test("legacy stale Cron and shared local Google values cannot enable another environment", () => {
  const controls = legacyControls({ triggers: { crons: ["*/5 * * * *"] } });
  expect(controls).toEqual({
    google: "preserve",
    cron: { enabled: false, schedule: "*/5 * * * *" },
  });
  const profile = deploymentProfile({
    ...sample,
    cron: controls.cron,
    services: { ...sample.services, google: controls.google },
  });
  expect(profileVariables(profile)).not.toHaveProperty("AUTH_GOOGLE_ENABLED");
  expect(
    profileSecrets(
      profile,
      { GOOGLE_CLIENT_ID: "shared.apps.googleusercontent.com", GOOGLE_CLIENT_SECRET: "never-copy" },
      ["BETTER_AUTH_SECRET"],
      [],
    ),
  ).toEqual({});
  expect(legacyControls({ vars: { AUTH_GOOGLE_ENABLED: "false" } }).google).toBe(false);
});
