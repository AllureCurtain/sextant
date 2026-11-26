# Capabilities and product presets

`packages/site-config/src/capabilities.ts` selects public build-time modules:
`billing`, `credits`, `apiKeys`, `files`, `ai`, `cache` and `newsletter`.
Use explicit booleans. Saved AI requires credits and private files. This file
contains no secrets and is shared by both apps, the API and creation tooling.

```text
pnpm project:create --target ../my-tool --name my-tool --brand "My Tool" --tagline "Finish your work" --preset free-tool
pnpm project:create --target ../my-saas --name my-saas --brand "My SaaS" --tagline "Organize your work" --preset subscription-saas
pnpm project:create --target ../my-ai --name my-ai --brand "My AI" --tagline "Create something useful" --preset ai-credit
```

The default `full` retains the existing template demonstration. `free-tool`
disables payments, credits, AI, user uploads, the cache example and newsletter;
it retains accounts and API keys. `subscription-saas` enables monthly/yearly
subscriptions and private files with zero credit grants and no AI. `ai-credit`
keeps the complete working feature set. New product presets select the neutral
product homepage; brand, tagline and descriptions come from public site config.
Editorial, legal and tool examples still need product-specific review.

Creation writes ordinary public capability/catalog/navigation files and records
the selected preset in its manifest and saved plan. Resume cannot silently
change that preset. Later customization edits those files directly. The preset
is an initial configuration, not a separate fork of the handlers or database.

## Server and interface behavior

Disabled module APIs return `404 { "error": "feature unavailable" }` before
auth/provider work, including direct authenticated requests. Built-in menus,
settings tabs, profile avatars, dashboard credit/billing sections and public
pricing/playground routes follow the same choice. Disabled public routes return
404 and leave the sitemap. Signup grants are zero when credits are off. Billing
without credits accepts only zero-grant subscriptions; remove active packs and
nonzero grants from `commerce.ts` first. Historical financial terms remain in
order snapshots. Disabling billing blocks webhook handling too: migrate/drain
existing subscriptions before turning off the module in an established product.

A module can be enabled but have no provider configured. `/api/config` reports
actual Stripe/AI availability, and AI submission stays disabled with an explicit
setup message. `PAYMENT_PROVIDER=none` cannot reactivate preserved Stripe keys.
Readiness reports module selections and configured/unconfigured/disabled provider
states without probing or charging external providers. Core readiness checks
cover the database, R2, KV and queue availability. Queued AI work sees the current
switch and releases its credit reservation without inference after AI is disabled.

Authentication, profile management, notifications and account recovery are core.
Even the free-tool preset retains an R2 bucket, a queue and KV for durable account
email and bounded maintenance progress. The `files` capability controls private
user uploads, not the mail outbox. Profile and first-deploy preflight reject
missing core bindings. AI bindings are omitted when AI is disabled. Cron remains
paused in new projects until explicitly enabled; normal queues still deliver mail.
Keep recovery enabled for a production service after capacity is reviewed.

## Business navigation

Add a local destination in `packages/site-config/src/site.ts`:

```ts
{ key: "business:projects", label: "Projects", to: "/projects" }
{ key: "business:reports", label: "Reports", to: "/reports", requires: "billing", audience: "admin" }
```

Both app and account menus accept `business:<slug>` keys with a local `to` path,
an optional capability requirement, and `authenticated`/`admin` audience. Existing
built-in keys remain compatible and cannot have their destinations overwritten.
Add the destination's ordinary TanStack route as product code; no shell edit is
needed. The app rail and mobile menu share the same filtering. Admin destinations
stay hidden from nonadmins. These presentation rules never replace authorization
inside a business route or API handler.

`widgets` remains presentation configuration. Newsletter presentation also
respects its backend capability. Other widgets do not become authorization rules.
See [Commerce](COMMERCE.md) and [Deployment profiles](DEPLOYMENT-PROFILES.md).

## Acceptance commands

`pnpm test:integration --suite capabilities` checks direct APIs, plan limits,
configured purchases and saved AI tasks against the selected public config.
`pnpm test:postgres --suite capabilities` runs the same contracts on PostgreSQL.
`pnpm test:capabilities` exercises signup, module visibility and business navigation
in a browser; add `--missing-ai` to verify the unavailable-provider state.
Local controlled providers are used; these commands do not make live charges.

The full template browser regression passed 47 tests with five optional-mode
skips. The pre-export unit suite passed 332 tests. Default D1 capability contracts
passed all three tests. Independent preset evidence is recorded separately for
issue #145.

PostgreSQL passed the same three capability contracts. The focused browser run
with the AI provider absent passed; disabled submission and its setup explanation
were verified. Catalog, capabilities and deployment profiles remain protected
configuration in template update bundles.

Product presets generate CI for the configured catalog and modules on both
database adapters: generic unit contracts, fast gates, both builds, product
browser/recovery/checkout, missing-provider behavior and credential verification.
Template demonstration regressions remain in the template CI. Unit tests use
stable library fixtures so product branding, paid-plan names and disabled AI do
not invalidate their contracts. Keep adding product-specific behavior tests.
