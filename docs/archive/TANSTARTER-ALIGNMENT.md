# TanStarter alignment

Reviewed against TanStarter's public homepage (`https://tanstarter.dev/`) and
documentation (`https://docs.tanstarter.dev/`), updated on 2026-12-09 following
full design-system unification, functional loop closure, and Round 4 parity
expansion. The benchmark is functional capability and project adoption — never
copying paid source code, assets, or commercial claims. Sextant retains its
MIT-licensed dual-Worker architecture (`apps/saas` TanStack Start + Hono paired
with `apps/content` Astro SEO/GEO).

## Reading the evidence

- **Implemented** means shipped code and automated checks in this repository; it
  does not imply a funded live third-party account or production revenue.
- **Controlled acceptance** uses isolated Workers, D1/PostgreSQL, and browser
  suites with explicit provider doubles.
- **Hosted acceptance** names a specific revision, environment, and receipt in an
  acceptance ledger.
- **Intentional differences** are stated explicitly below.
- **Owner-dependent acceptance** requires real deployment credentials, domain
  ownership, or live provider accounts owned by each adopter.

## Functional and adoption coverage

Paths beginning `src/` are relative to `apps/saas/`.

| Benchmark area                    | Sextant implementation and evidence                                                                                                                                    | Boundary / status                                                                                                                                                                |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start on Workers                  | `src/router.tsx`, `src/server-entry.ts`, modular `src/server/app.ts` + `src/server/routes/*`, `api-parity.test.ts` (56 routes)                                         | Implemented. Branded `NotFoundFallback` and `ErrorFallback` mounted on TanStack Router; independent Astro Worker retained.                                                       |
| Guided creation & updates         | `project:create`, `deploy:setup`, `project:launch`, and `project:update` in `packages/deploy-cli`, including `pnpm check:design` in generated downstream CI workflows  | Implemented and verified across D1 and PostgreSQL product workflows (`product-workflow.test.ts`).                                                                                |
| Design system & typography        | Root `DESIGN.md` (`Alabaster Ceramic` + `Pure Obsidian Glass` + `Maritime Brass`), self-hosted subsetted `.woff2` fonts in both apps, `pnpm check:design` CI gate      | Implemented. Zero requests to `fonts.googleapis.com`; circular View Transitions theme toggle synchronized across `apps/saas` and `apps/content`.                                 |
| Login, Magic Link & OAuth         | Credentials, **Better Auth `magicLink` passwordless email sign-in**, Google/GitHub OAuth, verification/resend, recovery, OAuth-aware `ProfileTab`, guarded deletion    | Implemented (`src/server/auth.ts`, `src/routes/login.tsx`, `src/components/settings/profile-tab.tsx`). Magic-link paths respect `AUTH_CREDENTIALS_ENABLED`.                      |
| Internationalization (`i18n`)     | Typed multi-locale dictionaries (`en`, `es`, `fr` in `src/locales/*`), cookie-persisted `LocaleProvider`, `<LocaleSwitcher />` widget, `<slug>.<locale>.md` blog files | Implemented (`src/lib/i18n.ts`, `src/components/locale-switcher.tsx`, `src/lib/blog-content.ts`). Defaults to `"en"` when unset so canonical SEO & suites stay stable.           |
| Administration & outbox ops       | Account search/filter/role/ban/session-revoke plus `PaymentAlertPanel`, `NewsletterSyncPanel` (`/api/admin/newsletter*`), and `StorageMaintenancePanel`                | Implemented (`src/routes/admin.tsx`). Self-admin protection and explicit confirmation checkboxes enforced.                                                                       |
| API keys                          | One-time raw display, SHA-256 hash verification, per-plan slot caps, immediate revocation, retained audit history                                                      | Implemented (`src/components/settings/api-keys-tab.tsx`, `src/server/routes/workspace.ts`).                                                                                      |
| Billing, Promo Codes & Creem MoR  | `PaymentProvider` registry supporting **Stripe** (subscriptions, credit packs, `STRIPE_ALLOW_PROMOTION_CODES`, `STRIPE_INVOICE_CREATION`) and **Creem MoR**            | Implemented (`src/server/payments/{stripe,creem,config,catalog}.ts`, `/api/webhooks/{stripe,creem}`). Both providers reconcile refunds against the atomic credit ledger.         |
| Private R2 files & avatars        | Account-isolated R2 uploads/downloads, per-plan quotas, private raster avatar endpoint, and on-demand admin orphan/stale storage sweeps                                | Implemented (`src/server/files.ts`, `src/components/profile-avatar-settings.tsx`, `src/components/storage-maintenance-panel.tsx`).                                               |
| Transactional email & newsletter  | Image-free `Alabaster Ceramic` HTML layout across all 8 templates (`@sextant/email`), durable outbox, and self-serve `/api/newsletter/unsubscribe` in both apps        | Implemented (`packages/email/src/templates/*`, `apps/content/src/components/Newsletter.astro`, `src/routes/waitlist.tsx`).                                                       |
| AI streaming chat & durable jobs  | **Real-time multi-turn SSE streaming chat** (`POST /api/ai/chat/stream` + `StreamingChatPanel`) plus durable Workers AI summary/translate/taglines/speech/image/search | Implemented (`src/server/generation-chat-stream.ts`, `src/routes/playground.tsx`). Uses atomic DB credit holds with automatic credit release on failure + history search/remove. |
| Free browser acquisition tools    | Client-side **OG Image Generator**, **Logo Icon Generator**, and **1280×720 60fps HTML5 Canvas + MediaRecorder Video Intro Generator** (`/tools/video-intro`)          | Implemented (`src/routes/tools/*`). All three utilities run 100% in the browser at zero credit cost and export PNG/SVG/WebM locally.                                             |
| Marketing & conversion blocks     | `HeroWorkbenchStage`, `DualWorkerFlow`, `CapabilitiesShowcase`, `IntegrationEcosystemStrip`, `PresetLaunchMatrix`, `EngineeringProofGrid`, and `ProductHome` parity    | Implemented (`src/routes/index.tsx`, `src/components/home/*`, `src/components/product-home.tsx`).                                                                                |
| Analytics, consent & support chat | Per-app browser analytics, live `ProfileTab` `/api/analytics/preferences` toggle synced with `window.__sextantGrowth`, and optional Crisp/Chatwoot loader              | Implemented (`packages/analytics`, `src/components/settings/profile-tab.tsx`, `src/components/support-chat.tsx`).                                                                |

## Remaining intentional architecture differences

- **Dual-Worker separation & dual databases:** Sextant intentionally pairs an
  independent Astro SEO/GEO Worker (`apps/content`) with the TanStack Start +
  Hono SaaS Worker (`apps/saas`), and implements both **Cloudflare D1** and
  **PostgreSQL (Hyperdrive)** behind `AppStore`, whereas TanStarter embeds
  Content Collections inside a single D1-only Worker.
- **Repository language hygiene:** All source files, documentation, comments, and
  built-in locales (`en`, `es`, `fr`) use Latin script in accordance with
  `AGENTS.md` (_No Chinese in the repo_). Adopters targeting CJK locales can add
  additional dictionary files (`zh.ts`, `ja.ts`) in downstream repositories.
- **Payments scope:** Stripe and Creem (Merchant-of-Record, including HMAC-SHA256
  webhook verification and refund reconciliation) are built in. Waffo Pancake
  auto-provisioning and destructive cloud-teardown CLI commands remain intentionally
  excluded in favor of explicit Cloudflare deployment gates.
- **Single-account tenancy:** Individual user entitlements and admin controls are
  shipped; multi-tenant B2B organizations and per-seat billing remain out of
  default template scope.

## Sources reviewed

- https://tanstarter.dev/
- https://docs.tanstarter.dev/
- https://docs.tanstarter.dev/payment
- https://docs.tanstarter.dev/payment/stripe
- https://docs.tanstarter.dev/payment/creem
- https://docs.tanstarter.dev/i18n
- https://docs.tanstarter.dev/blog
- https://docs.tanstarter.dev/cli
