# apps/content — Public content and GEO

Astro with the Cloudflare adapter. This app publishes public content; it must not
import SaaS authentication, billing, database or business-service code.

## Source of truth

- `src/data/publications.ts`: local guide definitions.
- `src/data/keywords.ts`: topic/Q&A examples; stable slugs and explicit standalone opt-in.
- `src/lib/publication.ts`: publication schema and lifecycle validation.
- `src/lib/publication-source.ts`: local/Ghost source selection and validated inventory.
- `src/lib/geo.ts`: public page inventory and shared SEO adapter.
- `../../docs/CONTENT-PUBLISHING.md` and `../../docs/SEO-GEO.md`: behavior and editorial rules.
- `../../docs/GHOST.md`: optional public import and webhook publishing.

## Rules

- Root repository rules apply: English-only, issue first, one task worktree/PR,
  no committed secrets, required checks and same-PR documentation.
- Preserve stable IDs/URLs. Rename through aliases; never expose draft/withdrawn
  bodies through pages, manifests, sitemap, llms exports or search.
- Visible authors, dates and citations must agree with structured data. Do not
  invent reviews, ratings, offers or evidence of search/AI performance.
- A keyword is not automatically a useful page. Keep short answers within a topic
  unless independent value justifies `standalone: true`.
- Keep origins explicit. `PUBLIC_SITE_URL` belongs to this app;
  `PUBLIC_SAAS_SITE_URL` is the product destination. Noindex is not access control.
- Local Markdown is trusted source code and needs review. Sanitize external HTML
  through the Ghost adapter; source failure must fail publication before deploy.
- Continue deriving discovery outputs from the public inventory. Do not bypass
  `scripts/validate-publication.mjs` or build Pagefind before validation.
- Reuse `@sextant/site-config`, `@sextant/seo` and `@sextant/analytics`; keep private
  services and credentials outside browser-visible packages.

## Development and validation

Use repository pnpm scripts: `pnpm dev:content`, `pnpm build:content`,
`pnpm typecheck`, and the relevant `pnpm test:content` / `pnpm test:ghost` suites.
The standard fast tier in the root AGENTS file still applies. For Astro background
servers, use the CLI's background mode and stop task-owned previews after testing.

Consult [Astro documentation](https://docs.astro.build) for framework changes.
This implementation uses typed publication data and `getStaticPaths`; it does not
use Astro content collections. Read `../../docs/decisions.md` before changing that.
