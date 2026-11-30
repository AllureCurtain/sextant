# Public SaaS discovery

`PUBLIC_SITE_URL` is the canonical SaaS origin. It must be a bare HTTPS origin, or HTTP on loopback for local development, without credentials, query or fragment. Invalid configuration suppresses canonical indexing and returns 503 for `/sitemap.xml`; incoming Host headers do not determine canonical URLs.

Curated public routes have distinct titles/descriptions, Open Graph/Twitter metadata and canonical links. The homepage document and social titles combine `siteConfig.brand.name` and `siteConfig.brand.tagline`, for example `Sextant — Open-source SaaS and content template for Cloudflare`. Both template and product modes use these existing public settings; project creation already replaces them with the adopter's identity. Keep the tagline concise and descriptive of the actual product. Other pages retain their own titles without repeating the homepage tagline.

Blog posts use their title, excerpt, date and optional cover metadata. The blog list canonical excludes pagination query state; individual articles remain discoverable through sitemap entries. Add new public product pages to `publicPages` in `apps/saas/src/lib/public-seo.ts`. Private/authentication and unknown routes receive noindex metadata and never appear in the sitemap.

`GET /sitemap.xml` lists curated public pages and enabled articles. Its public response has no `X-Robots-Tag: noindex` header. `GET /robots.txt` identifies that sitemap and excludes private/auth paths. `NO_INDEX=true` makes robots disallow all paths, emits an empty sitemap with a noindex response header, and applies noindex metadata/response headers to pages. These are crawler requests, not access control: authentication continues to protect private data. Actual indexing and ranking are not established by these files.

Set `siteConfig.blog.enabled=false` to remove blog navigation, return 404 from list/detail routes and omit all blog URLs from the sitemap. Other public pages continue to work. The Astro content site's independent origin, SEO generation and palette are unchanged.

`pnpm test:seo` runs local public-indexing fixtures with blog enabled and disabled, restoring the checked-in config afterward. The ordinary browser suite verifies noindex staging. Do not run config-mutating fixture commands concurrently in the same checkout.
