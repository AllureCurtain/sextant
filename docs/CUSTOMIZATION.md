# Customize a new Sextant project

Start with `pnpm project:create` from an installed template checkout to generate
a clean directory, apply brand/tagline and create isolated local configuration.
The [creation guide](PROJECT-CREATION.md) covers optional repository/deployment
steps and continuation. Generated projects clear the template's contacts and SEO
assets until you supply product-specific values.

Edit `packages/site-config/src/site.ts`. This typed, public module is shared by
the SaaS app, content app and email templates. It has no framework, database,
authentication or content-pipeline dependencies. Both apps still build and deploy
independently. Rebuild each app after changing it.

## Identity and metadata

Set `brand.name`, `brand.tagline`, `seo.saasDescription` and
`seo.contentDescription`. These values drive the shared headers, authentication
pages, application shell, landing footer, default metadata, content home,
`llms.txt` identity, welcome notification and transactional email signatures.
Names are plain text; HTML in email branding is escaped.

For example, change only these values in the existing configuration:

```ts
brand: {
  name: "Northstar",
  tagline: "A calmer place to plan your work",
},
```

`seo.saasImage`, `seo.contentImage`, `seo.saasIcon` and `seo.contentIcon` are
nullable paths to assets in the corresponding app's `public/` directory.
For example, `"/social.png"` reads that app's `public/social.png`. Setting a path
does not create or copy an asset. Replace the bundled images when rebranding.
Use `null` to omit an optional image/icon. Configured navigation and asset paths
must be local paths starting with one slash; external contact links must use HTTPS.

Deployment origins remain environment-specific: SaaS `PUBLIC_SITE_URL` controls
auth callbacks and email links; content `PUBLIC_SITE_URL` controls canonical URLs
and `PUBLIC_SAAS_SITE_URL` points to the separate SaaS deployment. Do not put
credentials, provider keys or environment-specific resource IDs in site config.

## Navigation and contact

`navigation.public` supplies both desktop and mobile SaaS menus. `footer`
supplies the homepage footer. Each entry has a `label` and a local `to` path.
The default links include Privacy, Terms and Cookies in both template and product
homepage modes, so visitors and crawlers can reach the legal pages from the homepage.
Review the example notices for your own product before publishing.

The November 29, 2026 check for #222 confirmed that SEOnaut reported `/terms` and
`/cookies` as orphan pages and that the production homepage linked to none of the
three notices. The shared default now supplies all three links to both homepage
components. The default site-configuration browser suite passed (five tests, one
optional-logo skip). A temporary product-mode run also passed the footer link-list
assertion; the broader suite stopped on its template-specific social-navigation
expectation. Product mode does not render that social navigation. No test or
product setting was changed to hide this difference. This is navigation acceptance,
not evidence of search indexing or ranking improvement.
Entries can be reordered, renamed or removed. Add the destination route before
linking a new page; configuration does not generate routes.

`navigation.app` uses the existing keys `dashboard`, `playground`, `settings`
and `admin`. Keys retain their route and icon; labels and order are configurable.
The admin item is always filtered for non-admin accounts, even when present in
configuration. Navigation visibility does not grant permission or disable routes.

`navigation.account` controls the account dropdown in authenticated SaaS headers
and the app shell. Reorder, rename or omit `dashboard`, `profile` and `billing`.
Profile opens `/settings?tab=profile`, including when another Settings tab was
selected; billing opens the dashboard billing section. An empty array still
provides the fixed Log out action. Configuration cannot replace logout, add
privileged actions or change server authorization. The menu supports keyboard
navigation, Escape/focus return and narrow screens. Public headers wait for the
session before choosing guest links or the account menu.

`navigation.content` and `contentFooter` work similarly for Astro. The special
`"$saas"` destination is supported in the content header and resolves to
`PUBLIC_SAAS_SITE_URL` (localhost in development).

Set `contact.email`, `securityEmail`, `github` and `discord` to real operator
destinations, or `null`. Unset channels are omitted, including the security email
paragraph. If no public channels remain, the page reports that contact details
have not been published. The default GitHub link points to the Sextant template;
replace it for a product. Contact email is not the transactional sender:
configure the existing `EMAIL_FROM` with your verified provider address. Without
that override, local development uses the configured name with
`noreply@example.com`; the fallback is not a verified production sender.

Use `social` for additional named HTTPS destinations, such as a video channel,
Bluesky, Mastodon, LinkedIn or a community site:

```ts
social: [
  { label: "Release videos", url: "https://www.youtube.com/@your-channel" },
],
```

The shared list combines configured GitHub/Discord, these social destinations and
the public support email. It appears in both app footers and the SaaS contact page;
empty lists render no social section. Security email stays separate on Contact.
Links use the current tab and readable labels. Duplicate destinations/labels,
credentials in URLs and non-HTTPS social URLs fail configuration validation.
New projects clear upstream social destinations as part of rebranding.

## Optional presentation

| Setting                    | Effect when false                                                   |
| -------------------------- | ------------------------------------------------------------------- |
| `widgets.themeToggle`      | Hides theme buttons; the existing saved/system theme still applies. |
| `widgets.notifications`    | Omits the application bell and its polling component.               |
| `widgets.newsletter`       | Omits the Astro homepage signup form and its inline script.         |
| `widgets.waitlist`         | Omits the SaaS homepage waitlist form.                              |
| `widgets.chat`             | Does not mount the Crisp loader or fetch its configuration.         |
| `widgets.contentAnalytics` | Prevents every Astro browser analytics provider, even with IDs set. |

These are presentation switches. Authentication, billing, API access controls,
background jobs, newsletter endpoints and server analytics retain their existing
contracts. Provider credentials are still required when a widget needs a service.
Price/credit definitions remain in `apps/saas/src/config/products.ts` and pricing
copy in `pricing.ts`; they already share the server's integer-money catalogue.

## Content still needs review

The template's articles, generated keyword answers, testimonials, showcase items,
homepage sales copy, documentation and legal text are sample editorial content.
Changing a brand does not turn those into accurate product claims. Review and
replace them before launch. Theme tokens stay in each app's stylesheets; this
configuration does not redesign the interface or unify the two apps' layouts.

## Verify the change

Run `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`
and `pnpm test:e2e`. The browser suite checks shared identity, metadata, contact
destinations, desktop/mobile navigation, widget visibility and admin isolation.
Keep both applications in the check when changing shared config.

To repeat alternate-brand acceptance, back up `site.ts`, temporarily replace its
contents with the following export, and run `pnpm test:e2e --site-config`:

```ts
export { northstarConfig as siteConfig } from "../../../tests/fixtures/northstar-site";
```

Restore your intended configuration afterward. The fixture uses alternate labels,
no contact destinations and all optional widgets off. The test harness creates
disposable local resources and a test mailbox; this check sends no external
emails. Unit tests also check HTML escaping in every transactional template.

## Recorded local acceptance — 2026-11-25

The original Northstar fixture was exercised in both applications with reordered/renamed
menus, no public contacts, no SEO assets and all presentation switches off. Mobile
screenshots were reviewed at 390 px. The full browser suite passed 22 tests; the
newsletter submission test was intentionally skipped because its form was off,
while the configuration test asserted that the form and script were absent.
The verification/password-reset suite passed four API tests and two browser tests.
Worker integration passed 42 tests (six provider-specific tests were skipped by
the standard harness). Both apps built successfully with the fixture.
The intended Sextant configuration
was restored after acceptance. Its full browser suite passed all 23 tests, and
its email suite passed all six API/browser checks. The final format, lint,
typecheck, 137 unit tests and both application builds passed.

The configuration browser test substitutes a local Crisp response and intercepts
its remote loader. A dummy analytics token was supplied during the disabled-widget
run, proving suppression with a configured value rather than an absent provider.
Welcome messages were read from the disposable local mailbox. HTML escaping is
covered separately for all seven transactional templates.

### Account and social follow-up — 2026-11-25

Issue #80 extends the fixture with renamed/reordered account destinations and
two labelled social URLs. Both apps built with the fixture, and all four focused
browser cases passed. The fixture links are checked without navigating to external
services. The intended configuration was restored afterward.

Default browser acceptance covers signed-in public navigation, delayed session
loading, keyboard/Escape focus return, profile-tab URL selection and refresh,
billing navigation, 390 px menu placement, and a failed sign-out followed by a
successful retry. Dark sidebar text exceeds 4.5:1 contrast. Existing account-switch
isolation, email recovery and controlled Google callbacks/logout still pass.
No real email or identity-provider acceptance is inferred from these local runs.
New project creation clears source social destinations, while older revisions
without the social field remain exportable. All newly added menu dependencies
were checked against their installed licenses and are MIT.

## Optional browser analytics

Configure each app independently with public build-time variables in its
`.env.example`. Cloudflare, Google Analytics, Umami, Plausible and Clarity are
available; the default is disabled. `widgets.contentAnalytics` disables the
entire content integration. These options do not change server Analytics Engine
events. See [browser analytics](BROWSER-ANALYTICS.md) for provider setup, manual
pageviews and the provider-owned collection boundary.

## Default theme and brand assets

`appearance.defaultTheme` is `light`, `dark` or `system` (the optional-field fallback and template default). The SaaS bootstrap applies it before hydration. When `widgets.themeToggle` is enabled, a valid saved light/dark choice takes precedence; blocked browser storage still permits the OS default and a session-only switch. When the switch is disabled, saved preferences are ignored and the configured default applies. System mode is resolved on each page load.

Optional `brand.logoLight` and `brand.logoDark` are local public asset paths. Put the referenced assets into **both** apps' `public/` directories because they deploy separately. If only one is configured it serves both modes. SaaS public and auth headers select the current theme; the always-dark app rail uses the dark asset. Brand text remains visible and accessible if an image fails. Logos are decorative beside that text. No remote asset is fetched by configuration.

Astro deliberately retains its warm, light content palette and uses the light logo (falling back to the dark asset). The SaaS theme preference does not affect the independently deployed content site. Social preview images and favicons remain separately configured under `seo`.

## Optional support chat

Crisp loads only in production by default, when `widgets.chat` is true and the Worker has a valid UUID `CRISP_WEBSITE_ID`. Set the public build variable `VITE_CHAT_IN_DEVELOPMENT=true` only when intentionally checking the widget locally. Missing/invalid configuration or blocked requests leaves navigation usable. A document contains one Crisp embed, preserved across React remounts; a failed script load can retry on the next mount. Disabling chat requires rebuilding and reloading the document, not an attempt to unload third-party state dynamically.

The integration does not send account identifiers or messages. Local acceptance intercepts the embed script; workspace delivery and support-agent behavior require the owner's Crisp setup and are not established by a loader test.

## 15-Minute Product Customization Playbook

Follow the generated `GETTING-STARTED.md` for the first interactive preview. Then review these five areas for your product.

1. **Brand, Navigation & Multi-Language (`packages/site-config/src/site.ts`)**
   - Set `homepage: "product"` (automatic when using a non-`full` preset in `pnpm create sextant`).
   - Update `brand.name`, `brand.tagline`, `seo.*`, and `contact.*`.
   - Configure active languages in one place via `i18n: { defaultLocale: "en", locales: ["en", "es", "fr"] }` (set `locales: ["en"]` to run English-only and automatically hide `<LocaleSwitcher />`).
   - Add or edit UI strings in `apps/saas/src/locales/{en,es,fr}.ts`; TypeScript enforces 100% key parity against `typeof en`.

2. **Plans, Credits & Payment Provider (`apps/saas/src/config/commerce.ts` & `apps/saas/.dev.vars`)**
   - Edit integer prices, included credits, and storage/API-key quotas in `apps/saas/src/config/commerce.ts`.
   - Choose **Stripe** (`PAYMENT_PROVIDER=stripe`, with optional `STRIPE_ALLOW_PROMOTION_CODES=true` and `STRIPE_INVOICE_CREATION=true`, verified via `pnpm stripe:catalog`) or **Creem Merchant of Record** (`PAYMENT_PROVIDER=creem`, verified via `pnpm creem:catalog` with `/api/webhooks/creem` HMAC-SHA256 signature and `refund.created` reconciliation).

3. **Streaming AI Assistant Persona & Starter Prompts (`apps/saas/src/config/ai-assistant.ts`)**
   - Edit `AI_ASSISTANT_PERSONAS` and `AI_STARTER_PROMPTS` in `apps/saas/src/config/ai-assistant.ts` to tailor the multi-turn SSE streaming assistant (`POST /api/ai/chat/stream`) to your product's domain without editing streaming or ledger internals.

4. **Localized Markdown Blog (`apps/saas/src/content/blog/`)**
   - Author default posts as `<slug>.md` and optional translations as `<slug>.es.md` or `<slug>.fr.md`. Missing translations fall back seamlessly to the English article with an automatic reader notice.

5. **Pre-Flight Workspace Diagnostic (`pnpm run doctor`)**
   - Run `pnpm run doctor` anytime during local setup or before deploying to verify your `site.ts` mode, `BETTER_AUTH_SECRET` entropy, database settings, Stripe/Creem key-mode alignment, webhook secrets, and localized blog files.
