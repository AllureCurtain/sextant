---
title: "Introducing Sextant: a Cloudflare-native SaaS starter"
date: "2026-11-14"
excerpt: "One repo, two decoupled Workers, all the plumbing already wired. Sextant gives you TanStack Start + Hono for your SaaS and Astro for SEO/GEO under an MIT license."
author: "Sextant Team"
slug: "introducing-sextant"
tags: ["announcement", "release"]
---

Sextant is an MIT-licensed starter for building a SaaS application and an independent content/SEO site on Cloudflare Workers. Guided project creation and shared public configuration let you launch a product quickly while keeping its branding, database bindings, and secrets completely independent.

## What's included

- **Accounts** — Better Auth with email/password, optional Google and GitHub OAuth, email verification, password recovery, profile avatars, and an admin panel.
- **Billing & Credits** — Stripe checkout, subscriptions, credit packs, customer portal, signature-verified webhooks, and an integer minor-unit credit ledger.
- **Data & Storage** — Typed `AppStore` adapters for Cloudflare D1 or PostgreSQL (via Hyperdrive), plus private R2 file storage with per-plan quotas.
- **Workers AI Playground** — Durable, owner-scoped jobs with atomic credit reservations for text summarization, translation, taglines, speech, image generation/editing, and web search.
- **Operations** — Queued email delivery, scheduled Cron recovery, readiness endpoints, and reviewed upstream template updates (`pnpm project:update`).

## Create a local project

With Node 22.23.4+, Git, and pnpm 12.16.1 installed, run:

```bash
pnpm create sextant my-saas --yes
cd my-saas
pnpm dev:saas
```

Run `pnpm dev:content` in a second terminal to preview the Astro content site locally. Creation installs dependencies, applies local D1 migrations, generates an auth secret, and uses the built-in test email provider — no cloud account is required to try it locally.

## Prepare for launch

When you are ready to deploy, configure your custom domains, Cloudflare resources, Stripe products, and sender credentials. Read the [setup guide](/docs) and [deployment guide](/docs/deployment) for the full launch checklist.
