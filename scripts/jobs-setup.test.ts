import { expect, test } from "vitest";
import { ensureJobQueues } from "./jobs-setup.mjs";
import { jobsConfig } from "./jobs-config.mjs";
test("job resources remain isolated and configure bounded retries with a dead-letter queue", () => {
  expect(jobsConfig("app-saas").consumers[0]).toMatchObject({
    max_retries: 5,
    dead_letter_queue: "app-saas-jobs-dlq",
  });
  expect(jobsConfig("staging-saas").producers[0].queue).not.toBe(
    jobsConfig("app-saas").producers[0].queue,
  );
});
test("setup creates only exact missing queues and reuses verified existing destinations", () => {
  const seen = new Set<string>();
  const created: string[] = [];
  ensureJobQueues("app-saas", "fixture.json", (_file: string, args: string[]) => {
    const command = args.indexOf("queues"),
      action = args[command + 1],
      name = args[command + 2];
    if (action === "create") {
      seen.add(name);
      created.push(name);
      return { status: 0 };
    }
    return seen.has(name)
      ? { status: 0, stdout: `Queue Name: ${name}\n` }
      : { status: 1, stderr: `Queue "${name}" does not exist.` };
  });
  expect(created).toEqual(["app-saas-jobs-dlq", "app-saas-jobs"]);
});
test("permission and network failures never trigger queue creation", () => {
  expect(() =>
    ensureJobQueues("app-saas", "fixture.json", () => ({ status: 1, stderr: "Unauthorized" })),
  ).toThrow("lookup failed");
});
