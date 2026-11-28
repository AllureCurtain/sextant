# @sextant/content

The public content and GEO site: Astro, static-first, deployed independently to
Cloudflare Workers. It does not import SaaS auth, billing or database code.

Published local guides in `src/data/publications.ts`, an optional sanitized Ghost
snapshot, and the topic table in `src/data/keywords.ts` feed one public inventory.
Short questions stay on topic pages unless explicitly marked `standalone`.
Build output includes pages, sitemap/robots, llms exports, a publication manifest,
301 aliases and Pagefind search. Drafts and withdrawn guides are not emitted.

## Commands

From this workspace:

```bash
pnpm dev        # http://localhost:4321
pnpm build      # Astro, publication validation, then Pagefind
pnpm check      # Astro type and template checks
```

From the repository root, `pnpm test:content` exercises publication lifecycle
and `pnpm test:ghost` exercises controlled Ghost imports.
`pnpm test:content:urls` checks the built directory URLs and aliases on local workerd. See [development](../../docs/development.md)
for setup and deploy commands. Configure your own bindings/origins before deployment.

## Guides

- [SEO and GEO](../../docs/SEO-GEO.md): both sites, outputs, checks and external outcomes.
- [Content publishing](../../docs/CONTENT-PUBLISHING.md): authoring, status, dates, aliases and validation.
- [Ghost](../../docs/GHOST.md): optional CMS source and rebuild trigger.
- [App rules](AGENTS.md) and [architecture](../../docs/ARCHITECTURE.md).
