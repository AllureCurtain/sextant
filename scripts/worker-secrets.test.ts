import { expect, test, vi } from "vitest";
import { listWorkerSecrets } from "./worker-secrets.mjs";

const name = "sextant-staging-postgres-saas";
const config = "/private/staging-postgres/saas.json";
const missing = {
  status: 1,
  stderr:
    `Worker "${name}" not found.\n` +
    "If this is a new Worker, run `wrangler deploy` first to create it.",
};

test("first staging secrets can initialize only the exact missing Worker", () => {
  const execute = vi.fn(() => missing);
  expect(listWorkerSecrets(config, name, execute)).toEqual([]);
  expect(execute.mock.calls[0][1]).toEqual(
    expect.arrayContaining(["secret", "list", "--config", config]),
  );
  expect(() => listWorkerSecrets(config, "another-worker", execute)).toThrow("Could not list");
});

test("existing staging secret names remain available for profile cleanup", () => {
  const secrets = [{ name: "BETTER_AUTH_SECRET", type: "secret_text" }];
  expect(
    listWorkerSecrets(config, name, () => ({ status: 0, stdout: JSON.stringify(secrets) })),
  ).toEqual(secrets);
});

test("auth, transport and malformed-list failures stop staging without provider output", () => {
  for (const result of [
    { status: 1, stderr: "Authentication failed private-provider-value" },
    { status: 1, stderr: "Network failure private-provider-value" },
    { ...missing, status: 2 },
    { ...missing, error: new Error("private-provider-value") },
    { status: 0, stdout: "private-provider-value" },
    { status: 0, stdout: '[{"value":"private-provider-value"}]' },
  ]) {
    expect(() => listWorkerSecrets(config, name, () => result)).toThrow("details omitted");
    expect(() => listWorkerSecrets(config, name, () => result)).not.toThrow(
      "private-provider-value",
    );
  }
});
