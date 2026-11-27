import { expect, it } from "vitest";
import { createHandoff, redeemHandoff } from "./handoff";
it("encrypts anonymous linkage, binds the destination and expires without granting consent", async () => {
  const secret = "test-only-secret-with-at-least-32-characters";
  const id = crypto.randomUUID();
  const now = Date.now();
  const token = await createHandoff(secret, "https://app.example.org", id, "guide-one", now);
  expect(token).not.toContain(id);
  expect(await redeemHandoff(secret, "https://app.example.org", token, now + 1000)).toEqual({
    id,
    campaign: "guide-one",
  });
  await expect(redeemHandoff(secret, "https://other.example.org", token, now)).rejects.toThrow();
  await expect(
    redeemHandoff(secret, "https://app.example.org", token, now + 300001),
  ).rejects.toThrow();
  await expect(
    redeemHandoff(secret, "https://app.example.org", token.slice(0, -5) + "aaaaa", now),
  ).rejects.toThrow();
});
