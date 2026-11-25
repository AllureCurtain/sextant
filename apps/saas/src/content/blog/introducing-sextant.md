---
title: "Introducing Sextant: a Cloudflare-native SaaS starter"
date: "2026-11-14"
excerpt: "One repo, two decoupled apps, all the plumbing already wired. Sextant ships a working SaaS on Cloudflare Workers so you can start from code, not a tutorial."
author: "Sextant Team"
slug: "introducing-sextant"
tags: ["announcement", "release"]
---

Sextant is an independent template for a content site and SaaS application that deploy separately to Cloudflare Workers. Shared configuration and guided setup help you start a product while keeping its identity, resources and secrets separate from this template.

This is sample editorial content. Replace it with your product story and verified claims before launch.

## What's included

- **Accounts** — Better Auth with credentials, optional Google/GitHub, verification, recovery, profile settings and guarded account deletion.
- **Billing** — Stripe test-mode checkout, subscriptions, credit packs, refunds and a customer portal. Credits are integers with an auditable ledger.
- **Data** — D1 or PostgreSQL through typed stores, plus private R2 files with quotas, upload policy and pagination.
- **AI examples** — saved text, translation, taglines, speech, captions, image generation/editing, search and typed decisions. Provider configuration and usage costs apply.
- **Operations** — durable jobs, required hosted rate limiters, readiness, monitoring and documented recovery checks.

## Create a local project

Use the Node and pnpm versions declared by the repository:

```bash
git clone https://github.com/AllureCurtain/sextant.git sextant-template
cd sextant-template
pnpm install --frozen-lockfile
pnpm project:create --target ../northstar --name northstar --brand "Northstar" --yes
cd ../northstar
pnpm dev:saas
```

Run `pnpm dev:content` in a second terminal inside the new project. Creation installs dependencies, applies local D1 migrations and generates a private auth secret. Local email uses the private test provider. External login, billing and inference require separate provider configuration.

## Prepare a real launch

Deployment needs your Cloudflare account, available resources and correct public origins. Configure sender domains, payment products, provider secrets and legal/editorial content before accepting real users. Costs depend on providers and usage; the template does not promise free production hosting.

Read the [setup guide](/docs) and [deployment guide](/docs/deployment). The repository's alignment and acceptance records distinguish implemented features, hosted evidence and owner-dependent checks.
