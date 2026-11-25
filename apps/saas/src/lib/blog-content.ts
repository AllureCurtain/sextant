import { z } from "zod";

const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(160);
const imageSchema = z
  .string()
  .max(2048)
  .refine((value) => {
    if (/[\s\\]/.test(value) || value.includes("\u0000")) return false;
    if (/^\/(?!\/)/.test(value)) return true;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password;
    } catch {
      return false;
    }
  }, "Use a local image path or HTTPS image URL");
const metadataSchema = z.strictObject({
  title: z.string().trim().min(1).max(200),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((value) => {
      const date = new Date(`${value}T00:00:00Z`);
      return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
    }, "Use a valid calendar date"),
  excerpt: z.string().trim().min(1).max(500),
  author: z.string().trim().min(1).max(100),
  slug: slugSchema.optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  category: z.string().trim().min(1).max(60).optional(),
  image: imageSchema.optional(),
  imageAlt: z.string().trim().max(200).optional(),
});
export type BlogSource = z.infer<typeof metadataSchema> & { slug: string; content: string };

/** A deliberately small author-controlled frontmatter format, not a YAML parser. */
export function parseBlogSource(raw: string, filename: string): BlogSource {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) throw new Error(`Missing blog frontmatter: ${filename}`);
  const values: Record<string, unknown> = {};
  for (const line of match[1]!.split(/\r?\n/)) {
    if (!line.trim() || line.trimStart().startsWith("#")) continue;
    const entry = line.match(/^(\w+):\s*(.+)$/);
    if (!entry || Object.hasOwn(values, entry[1]!))
      throw new Error(`Invalid or duplicate blog field: ${filename}`);
    const [, key, rawValue] = entry;
    const value = rawValue!.trim();
    const scalar = (item: string) => {
      const trimmed = item.trim();
      if (trimmed.startsWith('"')) return JSON.parse(trimmed) as unknown;
      if (trimmed.startsWith("'")) {
        if (!trimmed.endsWith("'")) throw new Error(`Invalid quoted blog field: ${filename}`);
        return trimmed.slice(1, -1);
      }
      return trimmed;
    };
    values[key!] =
      value.startsWith("[") && value.endsWith("]")
        ? value.slice(1, -1).trim()
          ? value.slice(1, -1).split(",").map(scalar)
          : []
        : scalar(value);
  }
  const data = metadataSchema.parse(values);
  const slug = slugSchema.parse(data.slug ?? filename.split("/").at(-1)?.replace(/\.md$/, ""));
  return { ...data, slug, content: raw.slice(match[0].length) };
}
export function parseBlogSources(files: Record<string, string>): BlogSource[] {
  const posts = Object.entries(files).map(([name, raw]) => parseBlogSource(raw, name));
  if (new Set(posts.map((post) => post.slug)).size !== posts.length)
    throw new Error("Duplicate blog slug");
  return posts.sort((a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug));
}
export function blogPage<T>(posts: readonly T[], requested: number, pageSize: number) {
  if (!Number.isInteger(pageSize) || pageSize < 1 || pageSize > 50)
    throw new Error("Invalid blog page size");
  const totalPages = Math.max(1, Math.ceil(posts.length / pageSize));
  const currentPage = Math.max(
    1,
    Math.min(Number.isSafeInteger(requested) ? requested : 1, totalPages),
  );
  return {
    posts: posts.slice((currentPage - 1) * pageSize, currentPage * pageSize),
    currentPage,
    totalPages,
  };
}
