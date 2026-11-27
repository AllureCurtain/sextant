import { anonymousId, campaignId } from "@sextant/analytics";

async function key(secret: string) {
  if (secret.length < 32) throw new Error("Handoff secret unavailable");
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(`sextant-growth-handoff:${secret}`),
  );
  return crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["encrypt", "decrypt"]);
}
const encode = (data: Uint8Array) =>
  btoa(String.fromCharCode(...data))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
export async function createHandoff(
  secret: string,
  audience: string,
  id: string,
  campaign: string,
  now = Date.now(),
) {
  if (!anonymousId(id) || !campaignId(campaign)) throw new Error("Invalid handoff data");
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    await key(secret),
    new TextEncoder().encode(JSON.stringify({ audience, id, campaign, expires: now + 300_000 })),
  );
  return encode(new Uint8Array([...iv, ...new Uint8Array(data)]));
}
export async function redeemHandoff(
  secret: string,
  audience: string,
  token: string,
  now = Date.now(),
) {
  if (!/^[\w-]{20,1500}$/.test(token)) throw new Error("Invalid handoff");
  const bytes = Uint8Array.from(atob(token.replace(/-/g, "+").replace(/_/g, "/")), (c) =>
    c.charCodeAt(0),
  );
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: bytes.slice(0, 12) },
    await key(secret),
    bytes.slice(12),
  );
  const data = JSON.parse(new TextDecoder().decode(plain));
  if (
    data.audience !== audience ||
    !anonymousId(data.id) ||
    !campaignId(data.campaign) ||
    !Number.isFinite(data.expires) ||
    data.expires < now ||
    data.expires > now + 300_000
  )
    throw new Error("Expired or invalid handoff");
  return { id: data.id as string, campaign: data.campaign as string };
}
