import { z } from "zod";
import type { Locale } from "./i18n";

export const BLOG_LOCALES = ["en", "es", "fr"] as const satisfies readonly Locale[];
const slugSchema = z
  .string()
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
  .max(160);
const localeSchema = z.enum(BLOG_LOCALES);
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
  locale: localeSchema.optional(),
  tags: z.array(z.string().trim().min(1).max(40)).max(12).default([]),
  category: z.string().trim().min(1).max(60).optional(),
  image: imageSchema.optional(),
  imageAlt: z.string().trim().max(200).optional(),
});
export type BlogSource = Omit<z.infer<typeof metadataSchema>, "locale"> & {
  slug: string;
  locale: Locale;
  content: string;
};

function deriveSlugAndLocale(filename: string): { baseSlug: string; fileLocale?: Locale } {
  const baseName = filename.split("/").at(-1)?.replace(/\.md$/, "") ?? "";
  const suffixMatch = baseName.match(/^(.+)\.(en|es|fr)$/);
  if (suffixMatch) {
    return { baseSlug: suffixMatch[1]!, fileLocale: suffixMatch[2] as Locale };
  }
  return { baseSlug: baseName };
}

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
  const { baseSlug, fileLocale } = deriveSlugAndLocale(filename);
  if (data.locale && fileLocale && data.locale !== fileLocale) {
    throw new Error(`Mismatched blog locale suffix and frontmatter: ${filename}`);
  }
  const slug = slugSchema.parse(data.slug ?? baseSlug);
  const locale: Locale = data.locale ?? fileLocale ?? "en";
  return { ...data, slug, locale, content: raw.slice(match[0].length) };
}

/**
 * Parse and validate all Markdown blog sources, resolving localized overrides
 * (`<slug>.<locale>.md`) for `requestedLocale` with seamless English fallback.
 */
export function parseBlogSources(
  files: Record<string, string>,
  requestedLocale: Locale = "en",
): BlogSource[] {
  const allPosts = Object.entries(files).map(([name, raw]) => parseBlogSource(raw, name));
  const seenKeys = new Set<string>();
  for (const post of allPosts) {
    const key = `${post.locale}:${post.slug}`;
    if (seenKeys.has(key)) throw new Error("Duplicate blog slug");
    seenKeys.add(key);
  }

  const bySlug = new Map<string, BlogSource>();
  for (const post of allPosts) {
    if (post.locale === "en" && !bySlug.has(post.slug)) {
      bySlug.set(post.slug, post);
    }
  }
  for (const post of allPosts) {
    if (post.locale === requestedLocale) {
      bySlug.set(post.slug, post);
    }
  }

  return [...bySlug.values()].sort(
    (a, b) => b.date.localeCompare(a.date) || a.slug.localeCompare(b.slug),
  );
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
