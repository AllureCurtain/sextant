import { siteConfig } from "@sextant/site-config";

/** Reviewed topic references. Short answers stay in the topic Q&A. */
export interface FaqEntry {
  /** Stable URL and anchor segment, independent of question wording. */
  slug: string;
  /** Opt in only when a reviewed answer merits a separate page. */
  standalone?: boolean;
  question: string;
  answer: string;
}
export interface KeywordRow {
  slug: string;
  keyword: string;
  description: string;
  faq: FaqEntry[];
  overview: string;
  reviewed: string;
  sources: { title: string; url: string }[];
}
export const SITE_NAME = siteConfig.brand.name;

export const KEYWORDS: KeywordRow[] = [
  {
    slug: "cloudflare-workers",
    keyword: "Cloudflare Workers",
    description: "What Cloudflare Workers is and when to use it for edge compute.",
    overview:
      "Sextant deploys its public content site and SaaS app as separate Cloudflare Workers. Workers supplies the runtime; the application's database, queues, files and third-party providers have their own configuration and limits. Test the complete deployed request path before making performance or cost claims.",
    faq: [
      {
        slug: "what-is-cloudflare-workers",
        question: "What is Cloudflare Workers?",
        answer:
          "Cloudflare Workers is a serverless compute platform that runs code on Cloudflare's edge network, close to end users, with no servers to manage.",
        standalone: false,
      },
      {
        slug: "when-should-i-use-cloudflare-workers",
        question: "When should I use Cloudflare Workers?",
        answer:
          "Use Workers when your application fits its runtime and resource limits and benefits from managed deployment. Sextant uses it for both public content and the SaaS API. Database location, external services and application work still affect response time.",
        standalone: false,
      },
      {
        slug: "does-cloudflare-workers-have-a-free-tier",
        question: "Does Cloudflare Workers have a free tier?",
        answer:
          "Cloudflare offers a Workers Free plan with usage limits. Check the current pricing and limits before deployment; D1, R2, Queues, email and other services have separate allowances and charges.",
        standalone: false,
      },
      {
        slug: "how-do-i-deploy-a-cloudflare-worker",
        question: "How do I deploy a Cloudflare Worker?",
        answer:
          "In Sextant, configure each app with the setup or launch workflow, build it, then run pnpm deploy:content or pnpm deploy:saas. The repository CI also deploys main after its checks pass. Review bindings and the exact target before publishing.",
        standalone: false,
      },
      {
        slug: "what-languages-run-on-workers",
        question: "What languages run on Workers?",
        answer:
          "Workers executes JavaScript and WebAssembly. Sextant is authored in TypeScript and compiled by its build tools. Other language routes depend on the provider toolchain and are not implemented by this template.",
        standalone: false,
      },
      {
        slug: "how-fast-are-workers-cold-starts",
        question: "How fast are Workers cold starts?",
        answer:
          "Workers uses isolates, but that alone does not establish your request latency. Measure the deployed application, including database and third-party calls; Sextant has no published cold-start benchmark or latency guarantee.",
        standalone: false,
      },
      {
        slug: "can-workers-talk-to-a-database",
        question: "Can Workers talk to a database?",
        answer:
          "Yes. Sextant supports a D1 binding or PostgreSQL through Hyperdrive for hosted deployments. KV is used for key-value data and R2 for objects; neither is interchangeable with the application SQL database.",
        standalone: false,
      },
      {
        slug: "is-cloudflare-workers-good-for-a-saas-backend",
        question: "Is Cloudflare Workers good for a SaaS backend?",
        answer:
          "It can fit a SaaS backend whose runtime, data and workload requirements match Workers. Sextant demonstrates authentication, multi-provider signed payments (Stripe and Paykeel), FIFO credit lots, OpenAPI 3.1, Dual-Plane Remote MCP, and queued work, but an adopter must verify their own provider configuration, limits and expected load.",
        standalone: false,
      },
    ],
    reviewed: "2026-12-25",
    sources: [
      {
        title: "Cloudflare Workers documentation",
        url: "https://developers.cloudflare.com/workers/",
      },
      {
        title: "Workers pricing and limits",
        url: "https://developers.cloudflare.com/workers/platform/pricing/",
      },
    ],
  },
  {
    slug: "astro-framework",
    keyword: "Astro framework",
    description: "Why Astro is a good fit for content-driven and GEO sites.",
    overview:
      "Astro renders Sextant's public guides and topic references from validated local data or an optional Ghost snapshot. This repository uses typed publication data rather than Astro content collections. HTML, metadata and public links are checked before Pagefind search is built; page count is not a search outcome.",
    faq: [
      {
        slug: "what-is-astro",
        question: "What is Astro?",
        answer:
          "Astro is a web framework for content-driven sites that renders pages to static HTML and ships no JavaScript unless you add it.",
        standalone: false,
      },
      {
        slug: "why-use-astro-for-a-content-site",
        question: "Why use Astro for a content site?",
        answer:
          "Astro can render readable HTML from reviewed content with optional interactive components. Sextant uses typed local publication data or a validated Ghost snapshot, then checks publication output before building search.",
        standalone: false,
      },
      {
        slug: "does-astro-work-on-cloudflare",
        question: "Does Astro work on Cloudflare?",
        answer:
          "Yes \u2014 the @astrojs/cloudflare adapter deploys Astro sites to Cloudflare Workers.",
        standalone: false,
      },
      {
        slug: "what-are-astro-content-collections",
        question: "What are Astro content collections?",
        answer:
          "Astro content collections provide a structured content loading and schema-validation system. Sextant currently uses its own typed publication data and validation inventory instead; its guides do not require migrating to collections.",
        standalone: false,
      },
      {
        slug: "does-astro-ship-javascript-to-the-browser",
        question: "Does Astro ship JavaScript to the browser?",
        answer:
          "Astro does not require client hydration for ordinary HTML components. Sextant does ship JavaScript for site search and enabled interactive features, so this site should not be described as having zero browser JavaScript.",
        standalone: false,
      },
      {
        slug: "can-astro-generate-many-pages-from-data",
        question: "Can Astro generate many pages from data?",
        answer:
          "Yes. getStaticPaths can generate routes from data. In Sextant, short answers stay in topic Q&A; a new standalone URL should serve a distinct reader task, not merely increase page count.",
        standalone: false,
      },
      {
        slug: "is-astro-good-for-seo",
        question: "Is Astro good for SEO?",
        answer:
          "Astro can emit readable HTML, canonical metadata and structured data. Those are technical foundations; useful content, crawler access and actual indexing still need separate review and measurement.",
        standalone: false,
      },
      {
        slug: "how-does-astro-compare-to-nextjs",
        question: "How does Astro compare to Next.js?",
        answer:
          "They support different rendering and application patterns. Sextant chooses Astro for its independent publication surface and TanStack Start for the product. No measured Astro-versus-Next.js size or performance comparison is provided here.",
        standalone: false,
      },
    ],
    reviewed: "2026-11-28",
    sources: [
      {
        title: "Astro framework documentation",
        url: "https://docs.astro.build/en/concepts/why-astro/",
      },
      {
        title: "Astro content collections",
        url: "https://docs.astro.build/en/guides/content-collections/",
      },
    ],
  },
  {
    slug: "tanstack-start",
    keyword: "TanStack Start",
    description: "What TanStack Start is and why it suits a Cloudflare Workers SaaS app.",
    overview:
      "Sextant uses TanStack Start and TanStack Router for its React product interface, modular /admin/* Governance Console, server rendering and reviewed server-function bridges. Hono handles the Zod v4 API, self-hosted OpenAPI 3.1 (/docs/api), and Dual-Plane Remote MCP (/api/mcp and /api/admin/mcp). The app deploys independently of the Astro publication surface; provider readiness and application authorization remain separate responsibilities.",
    faq: [
      {
        slug: "what-is-tanstack-start",
        question: "What is TanStack Start?",
        answer:
          "TanStack Start is a full-stack React framework with type-safe file-based routing, SSR, and server functions, built on TanStack Router and Vite.",
        standalone: false,
      },
      {
        slug: "can-tanstack-start-run-on-cloudflare-workers",
        question: "Can TanStack Start run on Cloudflare Workers?",
        answer:
          "Yes \u2014 it uses the Cloudflare Vite plugin and deploys to Workers as the official recipe.",
        standalone: false,
      },
      {
        slug: "is-tanstack-start-good-for-a-saas-app",
        question: "Is TanStack Start good for a SaaS app?",
        answer:
          "It provides routing, server functions and rendering that Sextant uses for its React product interface and modular /admin/* Governance Console, while Hono serves the OpenAPI 3.1 API and Remote MCP endpoints. Authentication, payment correctness, storage ownership and operational behavior remain application responsibilities.",
        standalone: false,
      },
      {
        slug: "what-are-server-functions",
        question: "What are server functions?",
        answer:
          "TanStack Start server functions expose typed server-side operations to application callers. Treat each callable operation as an entry point that still needs validation and authorization; TypeScript types do not enforce permissions.",
        standalone: false,
      },
      {
        slug: "how-does-routing-work-in-tanstack-start",
        question: "How does routing work in TanStack Start?",
        answer:
          "It uses TanStack Router's file-based routing: files under src/routes become routes with type-safe params and search.",
        standalone: false,
      },
      {
        slug: "does-tanstack-start-support-ssr",
        question: "Does TanStack Start support SSR?",
        answer: "Yes \u2014 SSR and streaming are built in and can be toggled per route.",
        standalone: false,
      },
      {
        slug: "is-tanstack-start-production-ready",
        question: "Is TanStack Start production-ready?",
        answer:
          "Check the current upstream release status and the versions pinned by your project. Sextant records its own build, Worker and browser acceptance; those results do not certify every framework feature or production workload.",
        standalone: false,
      },
      {
        slug: "how-do-i-deploy-tanstack-start",
        question: "How do I deploy TanStack Start?",
        answer:
          "Sextant uses the Cloudflare Vite integration. Configure deployment bindings and origin, run pnpm build:saas, then pnpm deploy:saas, or use the gated CI deployment. Its content app is deployed separately.",
        standalone: false,
      },
    ],
    reviewed: "2026-12-25",
    sources: [
      {
        title: "TanStack Start overview",
        url: "https://tanstack.com/start/latest/docs/framework/react/overview",
      },
      {
        title: "Sextant architecture",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/ARCHITECTURE.md",
      },
    ],
  },
  {
    slug: "d1-database",
    keyword: "Cloudflare D1",
    description: "What Cloudflare D1 is and how it pairs with Drizzle ORM.",
    overview:
      "Sextant's SaaS app uses Drizzle ORM with either Cloudflare D1 or PostgreSQL. D1 is the default SQLite-compatible database, with its own schema and migrations. The content app publishes public pages without accessing the SaaS business database.",
    faq: [
      {
        slug: "what-is-cloudflare-d1",
        question: "What is Cloudflare D1?",
        answer:
          "D1 is Cloudflare's managed SQL database with SQLite semantics. In Sextant it is one supported backend for the SaaS app; the public content app does not require a business database.",
        standalone: false,
      },
      {
        slug: "how-do-i-query-d1",
        question: "How do I query D1?",
        answer:
          "Use the D1 binding in a Worker directly, or Drizzle ORM for typed queries and migrations.",
        standalone: false,
      },
      {
        slug: "does-d1-support-migrations",
        question: "Does D1 support migrations?",
        answer:
          "Yes. Sextant keeps D1 SQL migrations in apps/saas/drizzle and applies them locally with pnpm db:migrate:local. PostgreSQL has a separate migration history; never apply one engine's migrations to the other.",
        standalone: false,
      },
      {
        slug: "is-d1-sqlite",
        question: "Is D1 SQLite?",
        answer: "Yes \u2014 D1 is built on SQLite and speaks the SQLite dialect of SQL.",
        standalone: false,
      },
      {
        slug: "how-do-i-set-up-drizzle-with-d1",
        question: "How do I set up Drizzle with D1?",
        answer:
          "Sextant already configures the D1 Drizzle adapter and DB binding. Use its local migration and deployment setup commands; keep application persistence inside the data layer rather than importing database schemas into content or browser modules.",
        standalone: false,
      },
      {
        slug: "does-d1-have-a-free-tier",
        question: "Does D1 have a free tier?",
        answer:
          "D1 offers free-plan allowances and usage limits. Consult Cloudflare's current D1 pricing and limits for reads, writes and storage, and measure your queries before estimating costs.",
        standalone: false,
      },
      {
        slug: "when-should-i-not-use-d1",
        question: "When should I not use D1?",
        answer:
          "Choose PostgreSQL when your requirements depend on PostgreSQL features, existing data or operational tooling. Check D1's current limits and representative query behavior instead of deciding from a generic database-size or heavy-join rule.",
        standalone: false,
      },
      {
        slug: "can-two-apps-share-a-d1-database",
        question: "Can two apps share a D1 database?",
        answer:
          "Workers can bind to the same D1 database, but Sextant's content app does not access the SaaS business database. The SaaS app selects D1 or PostgreSQL. The apps deploy independently; removing a workspace directory still requires updating root scripts and configuration.",
        standalone: false,
      },
    ],
    reviewed: "2026-11-28",
    sources: [
      {
        title: "Cloudflare D1",
        url: "https://developers.cloudflare.com/d1/",
      },
      {
        title: "D1 limits",
        url: "https://developers.cloudflare.com/d1/platform/limits/",
      },
      {
        title: "D1 pricing",
        url: "https://developers.cloudflare.com/d1/platform/pricing/",
      },
      {
        title: "Sextant database operations",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/development.md#postgresql-development",
      },
    ],
  },
  {
    slug: "better-auth",
    keyword: "Better Auth",
    description:
      "SaaS authentication with configurable login methods and D1 or PostgreSQL sessions.",
    overview:
      "Better Auth runs inside Sextant's SaaS Worker. Email/password and optional Google or GitHub login follow server configuration. Accounts and sessions use the selected D1 or PostgreSQL database through the Drizzle adapter; the content site does not manage authentication.",
    faq: [
      {
        slug: "what-is-better-auth",
        question: "What is Better Auth?",
        answer:
          "Better Auth is a TypeScript authentication library with built-in email/password, OAuth, and session management.",
        standalone: false,
      },
      {
        slug: "does-better-auth-work-on-cloudflare-workers",
        question: "Does Better Auth work on Cloudflare Workers?",
        answer:
          "Sextant runs Better Auth in its SaaS Worker. Its Drizzle adapter stores accounts and sessions in the selected D1 or PostgreSQL database; hosted PostgreSQL connects through Hyperdrive.",
        standalone: false,
      },
      {
        slug: "does-better-auth-support-google-login",
        question: "Does Better Auth support Google login?",
        answer:
          "Yes. Sextant enables Google login only when the method is selected and its server credentials are configured. Register the deployment's callback URL and verify the real consent flow for that deployment.",
        standalone: false,
      },
      {
        slug: "where-are-sessions-stored",
        question: "Where are sessions stored?",
        answer:
          "Sessions are stored in the selected SaaS database: D1 with the SQLite Drizzle adapter, or PostgreSQL with the PostgreSQL adapter. Changing DATABASE_PROVIDER selects another datastore; it does not copy accounts or sessions.",
        standalone: false,
      },
      {
        slug: "does-better-auth-do-password-reset",
        question: "Does Better Auth do password reset?",
        answer:
          "Yes. Sextant enqueues reset emails in its private durable outbox and delivers them through the configured email provider, such as Resend or Cloudflare Email. Confirm delivery and reset-token behavior on your own deployment.",
        standalone: false,
      },
      {
        slug: "is-better-auth-free",
        question: "Is Better Auth free?",
        answer: "Yes \u2014 it is open source (MIT) and free to self-host.",
        standalone: false,
      },
      {
        slug: "how-do-i-add-an-admin-role",
        question: "How do I add an admin role?",
        answer:
          "Sextant already enables Better Auth's role fields and pairs them with a modular /admin/* Governance Console using L1/L2/L3 risk tiers. Bootstrap the first administrator through the documented database setup, then manage roles and L3 approvals through a human admin session or use scoped sk_admin_* keys for the sextant-admin CLI and /api/admin/mcp. Generic Better Auth admin endpoints are blocked; changing browser UI does not grant permission.",
        standalone: false,
      },
      {
        slug: "can-better-auth-run-on-the-edge",
        question: "Can Better Auth run on the edge?",
        answer:
          "Sextant runs its configured Better Auth setup on Workers with the selected database adapter. Other plugins, providers and runtimes need their own compatibility and deployment checks.",
        standalone: false,
      },
    ],
    reviewed: "2026-12-25",
    sources: [
      {
        title: "Sextant authentication and sessions",
        url: "https://github.com/AllureCurtain/sextant/blob/main/apps/saas/src/server/auth.ts",
      },
      {
        title: "Sextant database adapters",
        url: "https://github.com/AllureCurtain/sextant/blob/main/apps/saas/src/server/data/index.ts",
      },
    ],
  },
  {
    slug: "stripe-billing",
    keyword: "Stripe billing",
    description:
      "How the SaaS app handles multi-provider billing (Stripe and Paykeel), webhooks, and FIFO credits.",
    overview:
      "Sextant routes billing through PAYMENT_PROVIDER across Stripe and Paykeel-backed providers (Creem MoR, Alipay OpenAPI V3, and WeChat Pay API V3). Hosted checkout, signed webhooks with verified promotion/discount reconciliation, FIFO expiring credit lots, bounded SXT-* redemption codes, and customer billing portals all default to test/sandbox mode so the template works without real money.",
    faq: [
      {
        slug: "how-does-the-saas-app-take-payments",
        question: "How does the SaaS app take payments?",
        answer:
          "Sextant supports Stripe as well as Paykeel-backed Creem MoR, Alipay OpenAPI V3, and WeChat Pay API V3 via PAYMENT_PROVIDER. Checkout sessions sell subscriptions or one-time credit packs, and signed webhook handling reconciles payment state, promotions/discounts, and the integer ledger; the browser return page alone never proves settlement.",
        standalone: false,
      },
      {
        slug: "is-stripe-in-test-mode",
        question: "Is Stripe in test mode?",
        answer:
          "Test or sandbox mode is the default across Stripe and Paykeel providers. Live Stripe payments require explicit STRIPE_MODE=live, APP_ENV=production, an HTTPS public origin, matching live credentials and catalog, and the production webhook signing secret. Prepare a separate production database and complete the operator checks in docs/PAYMENT-MODES.md; changing keys alone is insufficient.",
        standalone: false,
      },
      {
        slug: "how-are-stripe-webhooks-handled",
        question: "How are Stripe webhooks handled?",
        answer:
          "Webhook handlers across Stripe and Paykeel verify cryptographic signatures and payment mode, deduplicate provider events, and reconcile authoritative payment and discount/promotion totals before updating integer accounting. Test delivery, replay, cancellation and refund behavior for the configured endpoint.",
        standalone: false,
      },
      {
        slug: "what-is-stripe-checkout",
        question: "What is Stripe Checkout?",
        answer:
          "Stripe Checkout is a hosted payment page \u2014 the app redirects to it (with optional promotion codes and one-time PDF invoices) rather than building card forms. When PAYMENT_PROVIDER selects Creem, Alipay V3, or WeChat Pay V3, Sextant routes to that provider's hosted checkout or QR flow instead.",
        standalone: false,
      },
      {
        slug: "how-do-i-let-users-manage-billing",
        question: "How do I let users manage billing?",
        answer:
          "Stripe Billing Portal and Creem customer portals give subscribers a hosted page to update payment methods and cancel; the app links to the active provider's portal when supported.",
        standalone: false,
      },
      {
        slug: "how-are-credits-charged",
        question: "How are credits charged?",
        answer:
          "One credit is one integer unit and money uses integer minor units such as cents or fen. Credits are tracked in FIFO expiring lots (including bounded SXT-* redemption codes); the server checks entitlement and balance, reserves credits atomically for queued generation, and settles or refunds the reservation according to the result.",
        standalone: false,
      },
      {
        slug: "do-i-need-real-money-to-test",
        question: "Do I need real money to test?",
        answer:
          "No real charge is required for Stripe or Paykeel sandbox acceptance. Use test payment details and sandbox resources. Sandbox success does not verify live account activation, production catalog or live delivery.",
        standalone: false,
      },
      {
        slug: "what-events-does-the-webhook-handle",
        question: "What events does the webhook handle?",
        answer:
          "The application handles checkout, subscription, invoice, payment notification, and refund-related events for the configured provider (Stripe, Creem, Alipay V3, or WeChat Pay V3) according to docs/development.md and docs/COMMERCE.md. Configure that exact list for the deployment and verify signed delivery and replay behavior.",
        standalone: false,
      },
    ],
    reviewed: "2026-12-25",
    sources: [
      {
        title: "Sextant production payment procedure",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/PAYMENT-MODES.md",
      },
      {
        title: "Sextant commerce behavior",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/COMMERCE.md",
      },
    ],
  },
  {
    slug: "r2-storage",
    keyword: "Cloudflare R2",
    description: "Object storage on Cloudflare for files and uploads.",
    overview:
      "Sextant uses R2 for private file bodies and the selected SQL database for ownership and metadata. Server routes enforce download access, upload policy and plan quotas. R2's S3 compatibility and pricing are defined by Cloudflare; verify the operations and delivery path your product needs.",
    faq: [
      {
        slug: "what-is-cloudflare-r2",
        question: "What is Cloudflare R2?",
        answer:
          "R2 is S3-compatible object storage on Cloudflare with no egress fees, used for files and uploads.",
        standalone: false,
      },
      {
        slug: "how-is-r2-different-from-d1",
        question: "How is R2 different from D1?",
        answer: "D1 is a relational SQL database; R2 stores files and objects, not rows.",
        standalone: false,
      },
      {
        slug: "does-r2-have-a-free-tier",
        question: "Does R2 have a free tier?",
        answer:
          "R2 offers a free allowance for eligible storage and operations. Storage class, requests and connected services can have separate charges; consult the current pricing rather than assuming the complete file workflow is free.",
        standalone: false,
      },
      {
        slug: "is-r2-s3-compatible",
        question: "Is R2 S3-compatible?",
        answer:
          "R2 implements a documented subset of the S3 API. Check its compatibility table for the exact operations and headers your client uses; compatibility does not mean every S3 feature is available.",
        standalone: false,
      },
      {
        slug: "when-should-i-use-r2",
        question: "When should I use R2?",
        answer:
          "Use R2 for object bodies such as uploads and generated files. Sextant stores ownership and file metadata in the selected SQL database, checks access on the server and applies configured limits.",
        standalone: false,
      },
      {
        slug: "how-do-workers-access-r2",
        question: "How do Workers access R2?",
        answer:
          "Through an R2 bucket binding declared in wrangler config, exposed to the Worker at runtime.",
        standalone: false,
      },
      {
        slug: "does-r2-charge-for-egress",
        question: "Does R2 charge for egress?",
        answer:
          "Cloudflare lists direct R2 egress as free. Storage, operations and other connected services can still incur charges; check the current pricing and your delivery path.",
        standalone: false,
      },
      {
        slug: "can-r2-serve-public-files",
        question: "Can R2 serve public files?",
        answer:
          "R2 supports public delivery, but Sextant's user files are private and served through ownership-checked application routes. Do not make the private upload bucket public to fix a download error.",
        standalone: false,
      },
    ],
    reviewed: "2026-11-28",
    sources: [
      {
        title: "R2 S3 compatibility",
        url: "https://developers.cloudflare.com/r2/api/s3/api/",
      },
      {
        title: "R2 pricing",
        url: "https://developers.cloudflare.com/r2/pricing/",
      },
      {
        title: "Sextant private file storage",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/STORAGE.md",
      },
    ],
  },
  {
    slug: "pagefind-search",
    keyword: "Pagefind",
    description: "Build-time search for the content site with Pagefind.",
    overview:
      "Pagefind builds a static search index from published HTML. Sextant validates pages first, then indexes dist/client. Browser JavaScript powers search, while guides and topic navigation remain readable without it. Search results need a new successful build when content changes.",
    faq: [
      {
        slug: "what-is-pagefind",
        question: "What is Pagefind?",
        answer:
          "Pagefind is a build-time search library for static sites \u2014 it indexes built HTML and serves client-side search with no backend.",
        standalone: false,
      },
      {
        slug: "does-pagefind-need-a-server",
        question: "Does Pagefind need a server?",
        answer:
          "No \u2014 it runs fully in the browser against a static index generated at build time.",
        standalone: false,
      },
      {
        slug: "is-pagefind-fast",
        question: "Is Pagefind fast?",
        answer:
          "Pagefind splits its static search index into chunks. Actual download size and responsiveness depend on the content and query; inspect the built output and test representative searches on your target devices.",
        standalone: false,
      },
      {
        slug: "how-do-i-add-pagefind-to-astro",
        question: "How do I add Pagefind to Astro?",
        answer:
          "Sextant already integrates Pagefind. Run pnpm build:content: the build validates the publication inventory, then indexes dist/client. Search the built preview; the ordinary development server does not create a fresh search index.",
        standalone: false,
      },
      {
        slug: "does-pagefind-cost-anything",
        question: "Does Pagefind cost anything?",
        answer:
          "Pagefind is open source and does not require a hosted search subscription for this integration. Serving its static index still uses your hosting and bandwidth resources.",
        standalone: false,
      },
      {
        slug: "does-pagefind-work-without-javascript",
        question: "Does Pagefind work without JavaScript?",
        answer:
          "Pagefind search requires browser JavaScript. The guide pages, topic links and article content remain readable without running search; the site's fallback is ordinary navigation.",
        standalone: false,
      },
      {
        slug: "how-big-is-the-pagefind-index",
        question: "How big is the Pagefind index?",
        answer: "It is chunked and compressed; only the fragments a query needs are downloaded.",
        standalone: false,
      },
      {
        slug: "can-pagefind-search-a-generated-site",
        question: "Can Pagefind search a generated site?",
        answer:
          "Yes. Pagefind indexes the built HTML. Sextant validates publication state before indexing so draft and withdrawn guide bodies do not enter the public search output.",
        standalone: false,
      },
    ],
    reviewed: "2026-11-28",
    sources: [
      {
        title: "Pagefind documentation",
        url: "https://pagefind.app/",
      },
      {
        title: "Sextant content build",
        url: "https://github.com/AllureCurtain/sextant/blob/main/apps/content/package.json",
      },
    ],
  },
  {
    slug: "geo-optimization",
    keyword: "GEO optimization",
    description: "Generative engine optimization \u2014 being findable by AI answers.",
    overview:
      "GEO describes efforts to make useful, reliable content discoverable in generated answers. Sextant provides readable guides, consistent URLs and public text exports. Retrieval, unprompted brand mentions and source citations are different observations; neither page count nor a configured tool establishes success.",
    faq: [
      {
        slug: "what-is-geo",
        question: "What is GEO?",
        answer:
          "GEO is generative engine optimization \u2014 structuring content so AI answer engines can find, understand, and cite it.",
        standalone: false,
      },
      {
        slug: "how-is-geo-different-from-seo",
        question: "How is GEO different from SEO?",
        answer:
          "SEO concerns discovery in search; GEO describes efforts to be useful in generated answers. Both depend on accessible, reliable content. Q&A markup and llms.txt do not guarantee inclusion.",
        standalone: false,
      },
      {
        slug: "how-does-sextant-help-with-geo",
        question: "How does Sextant help with GEO?",
        answer:
          "It publishes static topic pages and sourced guides, consistent canonical URLs, a sitemap and optional machine-readable exports. Editorial quality and external discovery still need review.",
        standalone: false,
      },
      {
        slug: "why-qa-pages-for-geo",
        question: "Why Q&A pages for GEO?",
        answer:
          "A question-and-answer format can make an answer easier to read. Use a separate page only when it provides independent value; keep short, overlapping answers on the topic page.",
        standalone: false,
      },
      {
        slug: "does-structured-data-help-geo",
        question: "Does structured data help GEO?",
        answer:
          "Structured data describes visible content in a machine-readable form. Keep it accurate; it does not prove an engine will cite the page or show a rich result.",
        standalone: false,
      },
      {
        slug: "what-is-llmstxt-for",
        question: "What is llms.txt for?",
        answer:
          "llms.txt is an optional proposed Markdown entry point for consumers that choose to use it. Sextant generates it from public pages; its presence does not prove that a search or AI provider reads or cites the site.",
        standalone: false,
      },
      {
        slug: "how-many-pages-should-a-geo-site-have",
        question: "How many pages should a GEO site have?",
        answer:
          "Publish only as many pages as distinct reader tasks justify. Expand useful answers and consolidate overlapping ones; page count alone does not establish search rankings or AI citations.",
        standalone: false,
      },
      {
        slug: "is-geo-only-about-content",
        question: "Is GEO only about content?",
        answer:
          "Reliable answers and evidence are central. Reachable HTML, coherent URLs and provider access policy also matter. Verify actual retrieval and cited answers separately; technical checks alone cannot establish recommendation or traffic.",
        standalone: false,
      },
    ],
    reviewed: "2026-11-28",
    sources: [
      {
        title: "Google AI features and your website",
        url: "https://developers.google.com/search/docs/appearance/ai-features",
      },
      {
        title: "Sextant observation methodology",
        url: "https://github.com/AllureCurtain/sextant/blob/main/docs/DISCOVERY-OPERATIONS.md",
      },
    ],
  },
  {
    slug: "llms-txt",
    keyword: "llms.txt",
    description: "The llms.txt convention for making a site readable to LLMs.",
    overview:
      "Sextant emits optional llms.txt and llms-full.txt files from the validated public inventory. These follow a proposed convention and complement the HTML site. A provider may ignore them; ordinary crawling, indexing and useful sourced content still require independent verification.",
    faq: [
      {
        slug: "what-is-llmstxt",
        question: "What is llms.txt?",
        answer:
          "llms.txt is a proposed Markdown index at a site's root. An optional llms-full.txt can expose public text in one file; consumers decide whether and how to use these files.",
        standalone: false,
      },
      {
        slug: "why-add-llmstxt",
        question: "Why add llms.txt?",
        answer:
          "It provides an additional text index for consumers that choose to use it. Keep the HTML site crawlable; the file is not a replacement for normal discovery or evidence of citations.",
        standalone: false,
      },
      {
        slug: "does-sextant-generate-llmstxt",
        question: "Does Sextant generate llms.txt?",
        answer: "Yes \u2014 the content app builds llms.txt and llms-full.txt from the page list.",
        standalone: false,
      },
      {
        slug: "where-does-llmstxt-live",
        question: "Where does llms.txt live?",
        answer: "At the site root \u2014 `https://example.com/llms.txt`.",
        standalone: false,
      },
      {
        slug: "what-goes-in-llmstxt",
        question: "What goes in llms.txt?",
        answer:
          "A short site description plus a markdown list of the most useful pages with one-line summaries.",
        standalone: false,
      },
      {
        slug: "what-is-llms-fulltxt",
        question: "What is llms-full.txt?",
        answer:
          "Sextant's llms-full.txt contains text from the public inventory, including guides and topic answers. Noindex builds omit that content. It is a text export, not an access-control system or proof of AI ingestion.",
        standalone: false,
      },
      {
        slug: "is-llmstxt-a-standard",
        question: "Is llms.txt a standard?",
        answer:
          "It is a proposed convention. Different consumers may ignore it or interpret it differently; its presence does not establish indexing or AI citation.",
        standalone: false,
      },
      {
        slug: "does-llmstxt-replace-sitemapxml",
        question: "Does llms.txt replace sitemap.xml?",
        answer:
          "No. Keep the ordinary HTML navigation, canonical URLs and sitemap. llms.txt is an optional text export and has no role in replacing Search Console submission or indexing checks.",
        standalone: false,
      },
    ],
    reviewed: "2026-11-28",
    sources: [
      {
        title: "The llms.txt proposal",
        url: "https://llmstxt.org/",
      },
      {
        title: "Google AI search requirements",
        url: "https://developers.google.com/search/docs/appearance/ai-features",
      },
    ],
  },
];

export type PageKind = "overview" | "questions";
export const PAGE_KINDS: PageKind[] = ["overview", "questions"];
