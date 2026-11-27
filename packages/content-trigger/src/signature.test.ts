import { expect, it } from "vitest";
import { contentEventId, verifyGhostSignature } from "./signature";
it("verifies Ghost body+millisecond timestamp and rejects tampering and replay", async () => {
  const secret = "fixture-secret-with-32-or-more-characters";
  const now = Date.now();
  const body = '{"event":"post.published"}';
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const digest = [
    ...new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body + now))),
  ]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
  const header = `sha256=${digest}, t=${now}`;
  expect(await verifyGhostSignature(body, header, secret, now)).toBe(true);
  expect(await verifyGhostSignature(body + " ", header, secret, now)).toBe(false);
  expect(await verifyGhostSignature(body, header, secret, now + 300001)).toBe(false);
  expect(await verifyGhostSignature(body, null, secret, now)).toBe(false);
  expect(await contentEventId(body)).toBe(await contentEventId(body));
});
