# Content publication

New acquisition guides live in `apps/content/src/data/publications.ts`. The SaaS
Markdown blog remains independent; existing articles are not migrated or copied.
Each guide has a permanent ID, stable slug, type, status, author, real dates,
sources, body and optional related IDs, aliases, image and product action.

Use `draft` until editorial review is complete. `published` emits a page under
`/guides/<slug>/`; `withdrawn` emits neither that page nor its old redirects.
Dates must be real calendar dates, updates cannot precede publication, and future
published dates fail the build. Change `updated` for substantive edits. A title
edit leaves the URL alone. To rename a URL, put previous slugs in `aliases`.
Aliases generate Cloudflare static-asset 301 rules in `dist/client/_redirects`.
Content HTML uses trailing-slash directory URLs. Astro uses `trailingSlash: always`
and directory output; Cloudflare assets use `force-trailing-slash`. Old unsuffixed
page URLs redirect with 307; both alias shapes redirect with 301 directly to the
final page. Queries survive redirects, while canonical markup excludes query and
fragment values. Files such as `/sitemap.xml` and `/llms.txt` keep their filenames.
This convention is local to the content app; SaaS route semantics are independent.
Astro development enforces the slash form and may show 404 for a nonmatching URL;
backward-compatible HTTP redirects are verified on the built Worker asset server.
Withdrawn URLs return the host's normal 404 after deployment; no archive copy or
permanent 410 registry is maintained. Remove related references before withdrawal.

IDs and paths are unique across all states, including aliases. Related IDs must
resolve to another published entry. New short answers can remain on a topic's
questions page: the keyword helper requires a stable slug, and separate pages
are an explicit `standalone` opt-in. Existing question URLs are retained through the explicit legacy redirect registry.

`pnpm build:content` validates generated canonical links, headings, descriptions,
JSON-LD, hosted directory paths, redirect destinations, local links/anchors and sitemap/llms consistency before building Pagefind.
`pnpm test:content` executes draft, publication, edit/rename, noindex and withdrawal
in isolated temporary copies, including real Astro and Pagefind builds and
negative fixtures for malformed canonical paths, aliases and links.
`pnpm test:content:urls` checks all published pages and aliases against real local
workerd static assets, including query preservation and redirect-free canonicals.
For product adoption, use the [content review inventory and checklist](archive/CONTENT-REVIEW.md).

Set `PUBLIC_SITE_URL` to an HTTPS origin without paths, credentials, queries or
fragments. Invalid origins fail. The placeholder `example.com`, local origins and
`PUBLIC_NO_INDEX=true` emit noindex pages and empty sitemap/llms discovery lists.
Pagefind still searches the published local preview; it never sees draft bodies.
Noindex is not access control. Do not use a publicly reachable build for private
drafts. The public manifest contains only public paths and active redirects.

Local Markdown is maintained by trusted repository authors and can contain HTML.
Review it like source code. Remote content must be separately sanitized before
entering this model. Sources and dates are validated structurally; authors remain
responsible for factual accuracy and permission to publish images.

Guide pages expose the same author, dates and citations in visible text and
Article JSON-LD, with breadcrumbs. The SaaS homepage's SoftwareApplication and
Organization use configured identity and description; no prices, ratings or
reviews are invented. Offers can be added only when they agree with visible,
provider-backed product terms.

Product actions allow only `/`, `/signup`, `/pricing` and `/tools` on
`PUBLIC_SAAS_SITE_URL`. Their campaign values are authored `content`, `guide` and
the stable article ID. Incoming queries and personal identifiers are never copied.
This records a source, not automatic cross-origin user identity or consent.

The five sample guides document actual repository workflows and cite official
sources. They are not customer case studies. Before adoption, review the older
keyword examples for your product, accuracy and standalone value. Search indexing,
rankings and AI citations require separate dated observations. A valid build and
llms files are not evidence of those outcomes.

## Controlled acceptance (2026-11-27)

Format, lint (two pre-existing warnings), typecheck, 348 unit tests and both app
builds passed. The isolated lifecycle runner completed five real content builds.
Browser acceptance found the new guide via Pagefind and verified visible metadata,
source links and the generated product action. A 390px mobile viewport had 390px
scroll width. Local screenshots are retained under the ignored
`.sextant.local/growth-evidence/` directory. No production deployment, external
indexing or AI citation observation was performed.

## Guidebook presentation

The [content hub](CONTENT-HUB.md) documents featured-guide configuration, responsive
reading layouts, unique heading anchors and image fields. Article covers override
the default sharing image, with matching Open Graph, Twitter and Article metadata.
Ghost feature-image alt text is preserved. Local image paths are validated and
missing local assets fail publication.

The public `/rss.xml` summary feed includes published guides only. Draft,
withdrawal and noindex handling follows the public inventory. The publication
validator compares feed links with guide URLs before Pagefind is built.

## SaaS Markdown blog authoring

Add Markdown under `apps/saas/src/content/blog/`. This is an author-controlled repository pipeline, independent from the Astro keyword/GEO pipeline. It deliberately uses the existing Vite/Marked implementation rather than Content Collections or a CMS. Do not pass untrusted visitor Markdown to it: HTML in repository posts is trusted author content.

Every file begins with `---` frontmatter and ends the metadata with another `---`. Required scalar fields: `title` (1–200 characters), `date` (valid `YYYY-MM-DD`), `excerpt` (1–500) and `author` (1–100). Optional `slug` must use lowercase words separated by hyphens; otherwise the filename supplies it. Optional `tags` is an inline list of up to 12 short strings. Duplicate slugs, duplicate/unknown fields and invalid values fail validation rather than silently publishing bad pages.

Optional `category` adds a short category label. Optional `image` accepts a local path such as `/images/post.png` or HTTPS URL; provide `imageAlt` for an informative cover or omit it for a decorative image. Covers render in both list and detail views. Place local images in `apps/saas/public/`; real remote image availability remains the author's responsibility.

The small parser supports one-line scalars, JSON double-quoted strings, simple single-quoted strings and comma-separated inline tag arrays. It is not general YAML: no multiline values, nested mappings or commas inside tags. Use the existing posts as format examples.

`siteConfig.blog.pageSize` controls the list (integer 1–50, fallback 6). The checked-in three-post demo uses 2 to demonstrate navigation. `/blog` serves page 1 directly without a redirect. `/blog?page=2` survives reload and has its own canonical URL and page title; tracking parameters are excluded from canonical metadata. Invalid page requests use page 1 and excessive values clamp to the final page, including canonical metadata. Equal publication dates sort by slug. Dates display in English using UTC. Missing article slugs return 404.

Run `pnpm --filter @sextant/saas validate:blog` for a metadata check. The SaaS prebuild runs it automatically, and the application uses the same parser in development. A passing metadata check does not check the accuracy of sample prose or fetch remote images. Review product claims, dates, authors and cover rights before publishing.
