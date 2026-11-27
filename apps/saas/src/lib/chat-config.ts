import { z } from "zod";
const paths = z.array(z.string().regex(/^\/(?:[a-zA-Z0-9_-]+\/?)*$/)).max(30);
const options = {
  position: z.enum(["left", "right"]).default("right"),
  includePaths: paths.default(["/"]),
  excludePaths: paths.default([]),
};
export const chatConfigSchema = z.discriminatedUnion("provider", [
  z.object({ provider: z.literal("none") }),
  z.object({ provider: z.literal("crisp"), websiteId: z.uuid(), ...options }),
  z.object({
    provider: z.literal("chatwoot"),
    baseUrl: z.url().refine((value) => {
      const u = new URL(value);
      return (
        u.protocol === "https:" &&
        !u.username &&
        !u.password &&
        u.pathname === "/" &&
        !u.search &&
        !u.hash
      );
    }),
    websiteToken: z.string().regex(/^[a-zA-Z0-9_-]{8,200}$/),
    ...options,
  }),
]);
export type ChatConfig = z.infer<typeof chatConfigSchema>;
export type ChatEnvironment = {
  CHAT_PROVIDER?: string;
  CRISP_WEBSITE_ID?: string;
  CHATWOOT_BASE_URL?: string;
  CHATWOOT_WEBSITE_TOKEN?: string;
  CHAT_POSITION?: string;
  CHAT_INCLUDE_PATHS?: string;
  CHAT_EXCLUDE_PATHS?: string;
};
export function resolveChatConfig(env: ChatEnvironment): ChatConfig {
  const provider = env.CHAT_PROVIDER?.trim() || (env.CRISP_WEBSITE_ID ? "crisp" : "none");
  const result = chatConfigSchema.safeParse({
    provider,
    websiteId: env.CRISP_WEBSITE_ID,
    baseUrl: env.CHATWOOT_BASE_URL,
    websiteToken: env.CHATWOOT_WEBSITE_TOKEN,
    position: env.CHAT_POSITION || "right",
    includePaths: env.CHAT_INCLUDE_PATHS
      ? env.CHAT_INCLUDE_PATHS.split(",").map((s) => s.trim())
      : ["/"],
    excludePaths: env.CHAT_EXCLUDE_PATHS
      ? env.CHAT_EXCLUDE_PATHS.split(",").map((s) => s.trim())
      : [],
  });
  return result.success ? result.data : { provider: "none" };
}
export function chatVisible(config: ChatConfig, path: string) {
  if (config.provider === "none") return false;
  const matches = (prefix: string) =>
    prefix === "/" ||
    path === prefix.replace(/\/$/, "") ||
    path.startsWith(prefix.replace(/\/$/, "") + "/");
  return config.includePaths.some(matches) && !config.excludePaths.some(matches);
}
