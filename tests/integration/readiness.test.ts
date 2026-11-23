import { expect, test } from "vitest";
import { origin, sql } from "./helpers";

test("readiness probes real dependencies, requires monitoring auth and fails when the schema is unavailable", async () => {
  expect((await fetch(`${origin}/api/ready`)).status).toBe(401);
  const headers = { Authorization: "Bearer isolated-test-monitor-token-738194720145" };
  const check = () => fetch(`${origin}/api/ready`, { headers });
  const response = await check();
  expect(response.status).toBe(200);
  expect(response.headers.get("cache-control")).toBe("no-store");
  expect(await response.json()).toMatchObject({
    ready: true,
    checks: { database: "ok", files: "ok", cache: "ok" },
  });
  // Rename only this isolated run's table; restore it even if the assertion fails.
  await sql('ALTER TABLE "user" RENAME TO readiness_user_fixture');
  try {
    const result = await check();
    expect(result.status).toBe(503);
    expect(await result.json()).toMatchObject({ ready: false, checks: { database: "failed" } });
    expect((await fetch(`${origin}/api/health`)).status).toBe(200);
  } finally {
    await sql('ALTER TABLE readiness_user_fixture RENAME TO "user"');
  }
  expect((await check()).status).toBe(200);
});
