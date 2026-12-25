# Public SaaS discovery

`PUBLIC_SITE_URL` is the canonical SaaS origin. It must be a bare HTTPS origin, or HTTP on loopback for local development, without credentials, query or fragment. Invalid configuration suppresses canonical indexing and returns 503 for `/sitemap.xml`; incoming Host headers do not determine canonical URLs.

Curated public routes have distinct titles/descriptions, Open Graph/Twitter metadata and canonical links. The homepage document and social titles combine `siteConfig.brand.name` and `siteConfig.brand.tagline`, for example `Sextant — Open-source SaaS and content template for Cloudflare`. Both template and product modes use these existing public settings; project creation already replaces them with the adopter's identity. Keep the tagline concise and descriptive of the actual product. Other pages retain their own titles without repeating the homepage tagline.

Blog posts use their title, excerpt, date and optional cover metadata. The blog list canonical excludes pagination query state; individual articles remain discoverable through sitemap entries. Add new public product pages to `publicPages` in `apps/saas/src/lib/public-seo.ts`. Private/authentication and unknown routes receive noindex metadata and never appear in the sitemap.

`GET /sitemap.xml` lists curated public pages and enabled articles. Its public response has no `X-Robots-Tag: noindex` header. `GET /robots.txt` identifies that sitemap and excludes private/auth paths. `NO_INDEX=true` makes robots disallow all paths, emits an empty sitemap with a noindex response header, and applies noindex metadata/response headers to pages. These are crawler requests, not access control: authentication continues to protect private data. Actual indexing and ranking are not established by these files.

Set `siteConfig.blog.enabled=false` to remove blog navigation, return 404 from list/detail routes and omit all blog URLs from the sitemap. Other public pages continue to work. The Astro content site's independent origin, SEO generation and palette are unchanged.

`pnpm test:seo` runs local public-indexing fixtures with blog enabled and disabled, restoring the checked-in config afterward. The ordinary browser suite verifies noindex staging. Do not run config-mutating fixture commands concurrently in the same checkout.

## Public acquisition pages (`/waitlist` and `/roadmap`)

`/waitlist` reuses `POST /api/waitlist` to record an email and the fixed `waitlist-page` source. Submission is disabled until hydration and pending writes cannot be submitted again. Errors retain the value for retry; repeated accepted emails have the same success UI. This is local preference storage, not a newsletter subscription, email send or delivery promise. The existing API keeps its validation/rate limits and does not list addresses publicly.

`siteConfig.widgets.waitlist=false` replaces this page's form with a closed message and hides the homepage form. As documented for other widgets, this is a presentation flag, not an API permission setting. Review your privacy notice and retention practices for actual product use.

`/roadmap` renders typed editorial entries from `src/data/roadmap.ts` in Planned, In progress and Shipped groups. Replace the sample entries and the explicit example labels before publishing a real product roadmap. No voting API, promised release schedule or automation is implied. Empty groups show a clear empty state.

Both routes use the shared public header, configured footer links, route metadata and public sitemap. Change menu labels/order in `packages/site-config/src/site.ts`. Browser acceptance covers actual save/duplicate responses, controlled failure recovery, page navigation and a 390px layout; it sends no external messages.
