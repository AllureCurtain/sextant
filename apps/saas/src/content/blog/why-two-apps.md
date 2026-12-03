---
title: "Why Sextant is two apps, not one"
date: "2026-11-05"
excerpt: "The content site and the SaaS app share a repo and configuration, but deploy to separate Cloudflare Workers. Here is why that split pays off."
author: "Sextant Team"
slug: "why-two-apps"
tags: ["engineering", "architecture"]
---

Sextant keeps its SEO/GEO content site (`apps/content`) and SaaS product (`apps/saas`) in one pnpm monorepo with strict runtime boundaries. Each application compiles and deploys to its own Cloudflare Worker.

## The content application (`apps/content`)

`apps/content` uses Astro to render static guides, topic references, RSS feeds, `sitemap.xml`, `llms.txt`, and a client-side Pagefind search index. It never imports SaaS authentication, database, or billing code. Shared `@sextant/site-config` supplies brand identity, navigation, and product CTA origins.

Keeping the marketing and editorial surface in Astro means fast static HTML delivery, clean canonical URL and redirect control (`_redirects`), and zero risk of shipping bloated application bundles to readers.

## The SaaS application (`apps/saas`)

`apps/saas` uses TanStack Start and Hono. It owns user authentication, Stripe billing, integer credit ledgers, private R2 files, API keys, and the authenticated AI playground. D1 is the zero-config default database; PostgreSQL via Hyperdrive implements the exact same `AppStore` contract.

Because the two apps deploy to separate Workers, marketing writers and SEO updates can ship without triggering a SaaS backend deployment or risking account/billing regressions.

## Shared packages with enforced boundaries

The monorepo shares public configuration (`site-config`), SEO generators (`seo`), consent-gated analytics (`analytics`), email templates (`email`), and deployment CLI tooling (`deploy-cli`). CI enforces import direction via `pnpm check:boundaries` so browser/content code can never accidentally pull in server secrets or database schemas.
