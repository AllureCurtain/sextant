import { expect, test } from "vitest";
import { api, origin, register } from "./helpers";

test("verified user limit survives IP rotation and does not consume another user's allowance", async () => {
  const account = await register();
  for (let i = 0; i < 10; i++) {
    const response = await api(
      account,
      "credits/consume",
      "POST",
      {},
      { "CF-Connecting-IP": crypto.randomUUID(), "Idempotency-Key": "invalid" },
    );
    expect(response.status).toBe(400);
  }
  const blocked = await api(
    account,
    "credits/consume",
    "POST",
    {},
    { "CF-Connecting-IP": crypto.randomUUID(), "Idempotency-Key": "invalid" },
  );
  expect(blocked.status).toBe(429);
  expect(Number(blocked.headers.get("Retry-After"))).toBeGreaterThan(0);
  const other = await register();
  expect(
    (await api(other, "credits/consume", "POST", {}, { "Idempotency-Key": "invalid" })).status,
  ).toBe(400);
});
test("newsletter abuse is bounded without blocking liveness or webhook validation", async () => {
  const headers = {
    "Content-Type": "application/json",
    "CF-Connecting-IP": crypto.randomUUID(),
    "Idempotency-Key": "invalid",
  };
  for (let i = 0; i < 10; i++)
    expect(
      (await fetch(`${origin}/api/newsletter/subscribe`, { method: "POST", headers, body: "{}" }))
        .status,
    ).toBe(400);
  expect(
    (await fetch(`${origin}/api/newsletter/subscribe`, { method: "POST", headers, body: "{}" }))
      .status,
  ).toBe(429);
  expect((await fetch(`${origin}/api/health`, { headers })).status).toBe(200);
  expect(
    (await fetch(`${origin}/api/webhooks/stripe`, { method: "POST", headers, body: "{}" })).status,
  ).toBe(400);
});
