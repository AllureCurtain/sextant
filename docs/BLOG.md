# English blog authoring

Add Markdown under `apps/saas/src/content/blog/`. This is an author-controlled repository pipeline, independent from the Astro keyword/GEO pipeline. It deliberately uses the existing Vite/Marked implementation rather than Content Collections or a CMS. Do not pass untrusted visitor Markdown to it: HTML in repository posts is trusted author content.

Every file begins with `---` frontmatter and ends the metadata with another `---`. Required scalar fields: `title` (1–200 characters), `date` (valid `YYYY-MM-DD`), `excerpt` (1–500) and `author` (1–100). Optional `slug` must use lowercase words separated by hyphens; otherwise the filename supplies it. Optional `tags` is an inline list of up to 12 short strings. Duplicate slugs, duplicate/unknown fields and invalid values fail validation rather than silently publishing bad pages.

Optional `category` adds a short category label. Optional `image` accepts a local path such as `/images/post.png` or HTTPS URL; provide `imageAlt` for an informative cover or omit it for a decorative image. Covers render in both list and detail views. Place local images in `apps/saas/public/`; real remote image availability remains the author's responsibility.

The small parser supports one-line scalars, JSON double-quoted strings, simple single-quoted strings and comma-separated inline tag arrays. It is not general YAML: no multiline values, nested mappings or commas inside tags. Use the existing posts as format examples.

`siteConfig.blog.pageSize` controls the list (integer 1–50, fallback 6). The checked-in three-post demo uses 2 to demonstrate navigation. `/blog` serves page 1 directly without a redirect. `/blog?page=2` survives reload and has its own canonical URL and page title; tracking parameters are excluded from canonical metadata. Invalid page requests use page 1 and excessive values clamp to the final page, including canonical metadata. Equal publication dates sort by slug. Dates display in English using UTC. Missing article slugs return 404.

Run `pnpm --filter @sextant/saas validate:blog` for a metadata check. The SaaS prebuild runs it automatically, and the application uses the same parser in development. A passing metadata check does not check the accuracy of sample prose or fetch remote images. Review product claims, dates, authors and cover rights before publishing.
