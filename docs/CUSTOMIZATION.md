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
Entries can be reordered, renamed or removed. Add the destination route before
linking a new page; configuration does not generate routes.

`navigation.app` uses the existing keys `dashboard`, `playground`, `settings`
and `admin`. Keys retain their route and icon; labels and order are configurable.
The admin item is always filtered for non-admin accounts, even when present in
configuration. Navigation visibility does not grant permission or disable routes.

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

## Optional presentation

| Setting                    | Effect when false                                                   |
| -------------------------- | ------------------------------------------------------------------- |
| `widgets.themeToggle`      | Hides theme buttons; the existing saved/system theme still applies. |
| `widgets.notifications`    | Omits the application bell and its polling component.               |
| `widgets.newsletter`       | Omits the Astro homepage signup form and its inline script.         |
| `widgets.waitlist`         | Omits the SaaS homepage waitlist form.                              |
| `widgets.chat`             | Does not mount the Crisp loader or fetch its configuration.         |
| `widgets.contentAnalytics` | Omits the Astro Web Analytics snippet, even with a token set.       |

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

The Northstar fixture was exercised in both applications with reordered/renamed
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
