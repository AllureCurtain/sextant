import { z } from "zod";

const slug = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(100);
const date = z
  .string()
  .refine(
    (value) =>
      /^\d{4}-\d{2}-\d{2}$/.test(value) &&
      Number.isFinite(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value,
    "Use a real YYYY-MM-DD date",
  );
const https = z.url().refine((value) => {
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password;
}, "Use a public HTTPS URL");

/** Public image paths cannot escape the site's origin or normalize to another path. */
export function publicImage(value: string): boolean {
  if (/[\\\s]/.test(value) || [...value].some((char) => char.charCodeAt(0) < 32)) return false;
  if (value.startsWith("/")) {
    if (value.startsWith("//") || /[?#%]/.test(value)) return false;
    return value.split("/").every((part) => part !== "." && part !== "..");
  }
  return https.safeParse(value).success;
}

export const publicationSchema = z
  .object({
    id: slug,
    slug,
    title: z.string().trim().min(1).max(160),
    description: z.string().trim().min(1).max(300),
    type: z.enum(["tutorial", "use-case", "comparison", "case-study", "topic", "question"]),
    status: z.enum(["draft", "published", "withdrawn"]),
    author: z.object({
      name: z.string().trim().min(1),
      type: z.enum(["Person", "Organization"]),
      url: https.optional(),
    }),
    published: date,
    updated: date,
    sources: z.array(z.object({ title: z.string().trim().min(1), url: https })).min(1),
    related: z.array(slug).default([]),
    aliases: z.array(slug).default([]),
    body: z.string().trim().min(1).max(250_000),
    format: z.enum(["markdown", "html"]).default("markdown"),
    image: z.string().refine(publicImage, "Use a local image path or HTTPS URL").optional(),
    imageAlt: z.string().trim().max(500).default(""),
    imageWidth: z.number().int().positive().max(20000).optional(),
    imageHeight: z.number().int().positive().max(20000).optional(),
    cta: z
      .object({
        label: z.string().trim().min(1),
        target: z.enum(["/", "/signup", "/pricing", "/tools"]),
      })
      .optional(),
  })
  .strict()
  .refine((entry) => (entry.imageWidth === undefined) === (entry.imageHeight === undefined), {
    message: "Image width and height must be supplied together",
  })
  .refine((entry) => !!entry.image || (!entry.imageAlt && entry.imageWidth === undefined), {
    message: "Image metadata requires an image",
  });
export type Publication = z.infer<typeof publicationSchema>;

export function publicationInventory(
  input: unknown[],
  today = new Date().toISOString().slice(0, 10),
) {
  const entries = input.map((item) => publicationSchema.parse(item));
  const ids = new Set<string>();
  const paths = new Set<string>();
  for (const entry of entries) {
    if (ids.has(entry.id)) throw new Error(`Duplicate publication id: ${entry.id}`);
    ids.add(entry.id);
    if (entry.updated < entry.published)
      throw new Error(`Update predates publication: ${entry.id}`);
    if (entry.status === "published" && (entry.published > today || entry.updated > today))
      throw new Error(`Future publication date: ${entry.id}`);
    for (const path of [entry.slug, ...entry.aliases]) {
      if (paths.has(path)) throw new Error(`Duplicate publication path: ${path}`);
      paths.add(path);
    }
  }
  const published = entries.filter((entry) => entry.status === "published");
  const publicIds = new Set(published.map((entry) => entry.id));
  for (const entry of published) {
    if (entry.related.some((id) => id === entry.id || !publicIds.has(id)))
      throw new Error(`Unpublished or self-related content: ${entry.id}`);
  }
  return {
    entries,
    published,
    redirects: published.flatMap((entry) =>
      entry.aliases.map((alias) => ({ from: `/guides/${alias}`, to: `/guides/${entry.slug}/` })),
    ),
  };
}

export function siteOrigin(value: string, allowLocal = true) {
  const url = new URL(value);
  const local = ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  if (
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    url.pathname !== "/" ||
    /[\s\\]/.test(value) ||
    (url.protocol !== "https:" && !(allowLocal && local && url.protocol === "http:"))
  )
    throw new Error("Set a valid HTTPS site origin without a path, credentials, query or fragment");
  return url.origin;
}

/** Campaign values are authored identifiers, never copied from an incoming query. */
export function productEntry(origin: string, entry: Publication) {
  if (!entry.cta) return null;
  const url = new URL(entry.cta.target, siteOrigin(origin));
  url.searchParams.set("utm_source", "content");
  url.searchParams.set("utm_medium", "guide");
  url.searchParams.set("utm_campaign", entry.id);
  return url.href;
}
