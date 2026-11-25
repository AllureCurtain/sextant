import { z } from "zod";
export const SEARCH_PROVIDERS = ["ceramic", "exa", "linkup"] as const;
export const searchProviderSchema = z.enum(SEARCH_PROVIDERS);
export type SearchProvider = z.infer<typeof searchProviderSchema>;
export const searchUrlSchema = z
  .string()
  .max(2048)
  .refine((value) => {
    try {
      const url = new URL(value);
      return (
        ["http:", "https:"].includes(url.protocol) &&
        Boolean(url.hostname) &&
        !url.username &&
        !url.password
      );
    } catch {
      return false;
    }
  }, "Unsupported source URL");
export const searchItemsSchema = z.object({
  items: z
    .array(
      z.object({
        url: searchUrlSchema,
        title: z.string().trim().min(1).max(500),
        description: z.string().trim().max(3000).optional(),
      }),
    )
    .max(5),
});
export const searchResultSchema = searchItemsSchema.extend({ provider: searchProviderSchema });
