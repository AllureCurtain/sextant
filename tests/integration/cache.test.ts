import { expect, test } from "vitest";
import { api, origin, register } from "./helpers";

test("cache demo values are private to each user and cannot overwrite internal configuration", async () => {
  const first = await register();
  const second = await register();
  const key = `shared-${crypto.randomUUID()}`;
  expect((await api(first, `cache/${key}`, "PUT", { value: "first-user-value" })).status).toBe(200);
  expect(await api(second, `cache/${key}`).then((response) => response.json())).toEqual({
    value: null,
  });
  expect((await api(second, `cache/${key}`, "PUT", { value: "second-user-value" })).status).toBe(
    200,
  );
  expect(await api(first, `cache/${key}`).then((response) => response.json())).toEqual({
    value: "first-user-value",
  });

  const config = await fetch(`${origin}/api/config`).then((response) => response.json());
  const health = await fetch(`${origin}/api/health`).then((response) => response.json());
  const configKey = `server-cache:v1:public-config:${health.revision}:`;
  expect(
    (await api(first, `cache/${configKey}`, "PUT", { value: '{"googleOAuth":true}' })).status,
  ).toBe(200);
  expect(await fetch(`${origin}/api/config`).then((response) => response.json())).toEqual(config);
  expect(await api(second, `cache/${configKey}`).then((response) => response.json())).toEqual({
    value: null,
  });
  expect((await fetch(`${origin}/api/cache/${key}`)).status).toBe(401);
});

test("cache demo rejects invalid keys, extra fields and values beyond the UTF-8 bound", async () => {
  const account = await register();
  for (const key of ["x".repeat(129), "invalid%20key", "invalid%2Fkey"]) {
    expect((await api(account, `cache/${key}`)).status).toBe(400);
    expect((await api(account, `cache/${key}`, "PUT", { value: "value" })).status).toBe(400);
  }
  for (const value of [
    { value: 42 },
    { value: "valid", unrelated: true },
    { value: "x".repeat(65_537) },
    { value: "😀".repeat(20_000) },
  ]) {
    expect((await api(account, "cache/bounds", "PUT", value)).status).toBe(400);
  }
});
