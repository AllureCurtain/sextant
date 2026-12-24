export const capabilityKeys = [
  "billing",
  "credits",
  "apiKeys",
  "files",
  "ai",
  "cache",
  "newsletter",
] as const;
export type Capability = (typeof capabilityKeys)[number];
export type Capabilities = Record<Capability, boolean>;
export const presetNames = ["full", "free-tool", "subscription-saas", "ai-credit"] as const;
export type ProjectPreset = (typeof presetNames)[number];
export function defineCapabilities(input: Capabilities): Capabilities {
  if (
    !input ||
    Object.keys(input).some((key) => !capabilityKeys.includes(key as Capability)) ||
    capabilityKeys.some((key) => typeof input[key] !== "boolean")
  )
    throw new Error("Invalid public capabilities; use explicit boolean selections");
  if (input.ai && (!input.credits || !input.files))
    throw new Error("Saved AI requires credits and private files");
  return { ...input };
}
export function presetCapabilities(name: ProjectPreset): Capabilities {
  if (!presetNames.includes(name)) throw new Error("Unknown project preset");
  return defineCapabilities(
    name === "free-tool"
      ? {
          billing: false,
          credits: false,
          apiKeys: true,
          files: false,
          ai: false,
          cache: false,
          newsletter: false,
        }
      : name === "subscription-saas"
        ? {
            billing: true,
            credits: false,
            apiKeys: true,
            files: true,
            ai: false,
            cache: false,
            newsletter: false,
          }
        : {
            billing: true,
            credits: true,
            apiKeys: true,
            files: true,
            ai: true,
            cache: true,
            newsletter: true,
          },
  );
}
/** Auth mail uses the durable outbox even when private user uploads are disabled. */
export function requiredResources(caps: Capabilities) {
  return { files: true, jobs: true, kv: true, ai: caps.ai };
}
/** A disabled API is unavailable even to an authenticated caller. */
export function apiCapability(path: string): Capability | null {
  if (
    /^\/api\/(checkout|billing-portal|products|orders|webhooks\/(?:stripe|creem|alipay|wechat)|admin\/payment-alerts)(?:\/|$)/.test(
      path,
    )
  )
    return "billing";
  if (/^\/api\/(credits|usage|admin\/redemption-codes|admin\/credits)(?:\/|$)/.test(path))
    return "credits";
  if (/^\/api\/(keys|mcp)(?:\/|$)/.test(path)) return "apiKeys";
  if (/^\/api\/(files|account\/avatar|admin\/storage)(?:\/|$)/.test(path)) return "files";
  if (/^\/api\/ai(?:\/|$)/.test(path)) return "ai";
  if (/^\/api\/cache(?:\/|$)/.test(path)) return "cache";
  if (/^\/api\/(newsletter|admin\/newsletter)(?:\/|$)/.test(path)) return "newsletter";
  return null;
}
export function pageCapability(path: string): Capability | null {
  if (/^\/pricing(?:[/?#]|$)/.test(path)) return "billing";
  if (/^\/playground(?:[/?#]|$)/.test(path)) return "ai";
  return null;
}
