/** Ghost signs the exact raw body followed by its millisecond timestamp. */
export async function verifyGhostSignature(
  body: string,
  header: string | null,
  secret: string,
  now = Date.now(),
) {
  const match = /^sha256=([a-f0-9]{64}), t=(\d{13})$/.exec(header ?? "");
  if (!match || secret.length < 32 || Math.abs(now - Number(match[2])) > 300_000) return false;
  const signature = Uint8Array.from(match[1].match(/../g)!, (hex) => parseInt(hex, 16));
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  return crypto.subtle.verify("HMAC", key, signature, new TextEncoder().encode(body + match[2]));
}
export const supportedEvents = new Set([
  "site.changed",
  "post.published",
  "post.published.edited",
  "post.unpublished",
  "post.deleted",
]);
export async function contentEventId(body: string) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)))]
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}
