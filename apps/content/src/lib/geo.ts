import { contentPath } from "./paths";
import sanitizeHtml from "sanitize-html";
import { siteConfig } from "@sextant/site-config";
/**
 * Build-time SEO/GEO helpers for the content site.
 *
 * The heavy lifting (sitemap, llms.txt, JSON-LD) lives in `@sextant/seo`;
 * this module adapts the keyword table to that package's `SeoPage` shape so
 * every generated file is derived from the same source of truth.
 */
import { KEYWORDS, PAGE_KINDS, SITE_NAME, type FaqEntry, type KeywordRow } from "../data/keywords";
import {
  articleJsonLd,
  faqJsonLd,
  llmsFullTxt,
  llmsTxt,
  sitemapXml,
  type SeoPage,
} from "@sextant/seo";

import { inventory } from "./publication-source";
import { siteOrigin } from "./publication";

export { SITE_NAME };

// Canonical origin for sitemap/JSON-LD/canonical links. Set PUBLIC_SITE_URL
// at build time; falls back to the same placeholder as astro.config.mjs.
export const SITE = siteOrigin(import.meta.env.PUBLIC_SITE_URL ?? "https://example.com");
export const NO_INDEX =
  import.meta.env.PUBLIC_NO_INDEX === "true" ||
  ["example.com", "localhost", "127.0.0.1", "[::1]"].includes(new URL(SITE).hostname);

/** Path for a keyword page kind, e.g. `/keywords/foo` and `/keywords/foo/questions`. */
export function pagePath(row: KeywordRow, kind: "overview" | "questions"): string {
  return contentPath(
    kind === "overview" ? `/keywords/${row.slug}` : `/keywords/${row.slug}/questions`,
  );
}

/** Deterministic slug for a question, used in its page path. */
export function questionSlug(question: string): string {
  return question
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

/** Path for a single question page, e.g. `/keywords/foo/questions/what-is-x`. */
export function questionPath(row: KeywordRow, question: string): string {
  const entry = row.faq.find((item) => item.question === question);
  const slug = entry?.slug ?? questionSlug(question);
  return entry?.standalone === true
    ? `/keywords/${row.slug}/questions/${slug}/`
    : `/keywords/${row.slug}/questions/#${slug}`;
}

/** Every page on the site as a `SeoPage` — feeds all generated files. */
export function allPages(): SeoPage[] {
  const pages: SeoPage[] = [
    {
      path: "/",
      title: siteConfig.content?.metaTitle ?? siteConfig.content?.title ?? `${SITE_NAME} guides`,
      description: siteConfig.seo.contentDescription,
    },
  ];
  for (const row of KEYWORDS) {
    for (const kind of PAGE_KINDS) {
      const path = pagePath(row, kind);
      if (kind === "overview") {
        pages.push({
          path,
          title: `${row.keyword}: Overview`,
          description: row.description,
          body: row.overview,
        });
      } else {
        pages.push({
          path,
          title: `${row.keyword}: Questions`,
          description: `Common questions about ${row.keyword}.`,
          body: row.faq.map((f) => `### ${f.question}\n${f.answer}`).join("\n\n"),
        });
      }
    }
    // One page per question.
    for (const entry of row.faq.filter((entry) => entry.standalone === true)) {
      pages.push({
        path: questionPath(row, entry.question),
        title: entry.question,
        description: entry.answer.slice(0, 160),
        body: `**${entry.question}**\n\n${entry.answer}`,
      });
    }
  }
  pages.push(
    { path: "/keywords", title: "Topics", description: "Browse product and engineering topics." },
    {
      path: "/guides",
      title: "Guides",
      description: "Practical product guides with sources and publishing history.",
    },
  );
  pages.push(
    ...inventory.published.map((entry) => ({
      path: `/guides/${entry.slug}`,
      title: entry.title,
      description: entry.description,
      body:
        entry.format === "html"
          ? sanitizeHtml(entry.body, { allowedTags: [], allowedAttributes: {} })
          : entry.body,
      updated: entry.updated,
    })),
  );
  return pages.map((page) => ({ ...page, path: contentPath(page.path) }));
}

export function buildSitemap(): string {
  return sitemapXml(SITE, NO_INDEX ? [] : allPages());
}

/**
 * Rewrite root-relative markdown link targets in a body to absolute URLs.
 * llms-full.txt is consumed out of page context, so `/guides/x/` links must
 * carry the origin to remain followable.
 */
export function absoluteMarkdownLinks(body: string, site: string): string {
  return body.replace(
    /\[([^\]]*)\]\((\/(?!\/)[^)\s]+)\)/g,
    (_match, text: string, href: string) => {
      return `[${text}](${site}${href})`;
    },
  );
}

/** Copy pages with absolute link targets and absolutized in-body links for llms exports. */
export function absoluteLlmsPages(pages: SeoPage[], site: string): SeoPage[] {
  return pages.map((page) => ({
    ...page,
    path:
      page.path.startsWith("/") && !page.path.startsWith("//") ? `${site}${page.path}` : page.path,
    body: page.body === undefined ? undefined : absoluteMarkdownLinks(page.body, site),
  }));
}

export function buildLlmsTxt(): string {
  return llmsTxt(SITE_NAME, NO_INDEX ? [] : absoluteLlmsPages(allPages(), SITE));
}
export function buildLlmsFullTxt(): string {
  return llmsFullTxt(SITE_NAME, NO_INDEX ? [] : absoluteLlmsPages(allPages(), SITE));
}

export function articleLd(row: KeywordRow): Record<string, unknown> {
  return articleJsonLd({
    title: `${row.keyword}: Overview`,
    description: row.description,
    url: SITE + pagePath(row, "overview"),
    siteName: SITE_NAME,
  });
}
export function faqLd(row: KeywordRow): Record<string, unknown> {
  return faqJsonLd(row.faq);
}

/** FAQ JSON-LD for a single question (used on each per-question page). */
export function faqLdForEntry(entry: FaqEntry): Record<string, unknown> {
  return faqJsonLd([entry]);
}

export function canonical(path: string): string {
  return SITE + contentPath(path);
}
