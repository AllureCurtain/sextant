# Optional browser analytics

Both apps use `@sextant/analytics` for one optional browser provider per document.
No provider script is loaded by default. These settings are independent of the
server-side `ANALYTICS_PROVIDER` registry and its Analytics Engine business events.
Changing browser settings does not enable or disable those server events.

## Configure each app

Copy the relevant app's `.env.example` to `.env.local`, or export the public
values in its build environment. Use `PUBLIC_` for Astro and `VITE_` for SaaS.
These are **public build-time values**, not secrets or Wrangler runtime bindings.
Adding them to `.dev.vars` alone does not configure a browser bundle. Rebuild and
redeploy the affected app after a change. Keep staging variables separate from
production; never reuse an analytics production ID in isolated tests.

| Suffix after `PUBLIC_` or `VITE_` | Purpose                                                                             |
| --------------------------------- | ----------------------------------------------------------------------------------- |
| `BROWSER_ANALYTICS_PROVIDER`      | `none` (default), `cloudflare`, `google`, `umami`, `plausible`, `clarity`           |
| `CF_ANALYTICS_TOKEN`              | Cloudflare's 32-character site token                                                |
| `GA_MEASUREMENT_ID`               | GA4 web stream measurement ID, beginning `G-`                                       |
| `UMAMI_WEBSITE_ID`                | Umami website UUID                                                                  |
| `UMAMI_SCRIPT_URL`                | HTTPS tracker URL; defaults to `https://cloud.umami.is/script.js`                   |
| `PLAUSIBLE_SCRIPT_URL`            | Current site-specific HTTPS script URL copied from Plausible's installation snippet |
| `CLARITY_PROJECT_ID`              | Public Clarity project ID                                                           |
| `ANALYTICS_IN_DEVELOPMENT`        | `false` by default; explicit `true` enables development testing                     |

Example SaaS production build configuration:

```dotenv
VITE_BROWSER_ANALYTICS_PROVIDER=google
VITE_GA_MEASUREMENT_ID=G-YOURSTREAM
```

Example independently hosted Umami content-site configuration:

```dotenv
PUBLIC_BROWSER_ANALYTICS_PROVIDER=umami
PUBLIC_UMAMI_WEBSITE_ID=00000000-0000-4000-8000-000000000001
PUBLIC_UMAMI_SCRIPT_URL=https://stats.example.com/script.js
```

Replace example values with your own site's identifiers. IDs are validated before
initialization. Script URLs require HTTPS without credentials, query strings or
fragments. Use a current supported script; this does not adapt arbitrary older
tracker variants. An invalid active configuration fails before loading a provider.

`widgets.contentAnalytics=false` prevents all content-site providers from loading.
Setting a provider to `none` disables it even if IDs are present. For compatibility,
`PUBLIC_CF_ANALYTICS_TOKEN` alone opts Astro into Cloudflare in production unless
an explicit provider overrides it. SaaS always requires the provider selector.
Development builds suppress every provider unless the explicit testing opt-in is
set. A preview built in production mode follows its build-time settings: keep the
provider `none` in preview environments if tracking is unwanted.

## Provider setup and navigation

- **Cloudflare:** copy the Web Analytics token into the appropriate app variable.
  Disable Cloudflare's dashboard-managed automatic injection if using this loader;
  installing both creates duplicate beacons. The beacon owns initial and SPA
  navigation measurement. Sextant supplies valid JSON with `spa: true` and does
  not send additional pageview commands.
- **Google Analytics:** create a GA4 web stream and set its measurement ID. Turn
  **Enhanced measurement off** for this integration, including history pageviews,
  search, form and click measurements. Do not install a second Google tag or GTM
  pageview trigger. Sextant sets `send_page_view: false` and sends one explicit
  pageview on the initial route and each pathname change. Automatic enhanced
  measurement is controlled in the provider dashboard, not by this flag.
- **Umami:** use a tracker supporting the v2+ manual `track(object)` API. Automatic
  tracking is disabled with `data-auto-track=false`; explicit payloads contain
  only website ID, path, hostname and sanitized referrer. Sextant does not enable
  click, performance, error, replay or identity tracking.
- **Plausible:** use the current v2 site-specific script URL from **General → Site
  installation**. It supports `plausible.init` and `autoCapturePageviews: false`.
  Sextant disables automatic pageviews, forms, file downloads and outbound links,
  then sends manual pageviews. A request transform strips query/hash from event
  URLs and retains only the referring origin. The legacy domain-based snippet
  is not interchangeable with this integration.
- **Clarity:** use the project ID from your Clarity installation settings. Its
  script owns navigation and recording; Sextant only loads it once, without
  calling `identify`, custom events or custom user properties. Review masking,
  page exclusions and collection settings in your project before enabling it on
  an authenticated product. Clarity is session recording, not only page counts.

The SaaS controller survives component remounts without adding a second script.
Manual providers deduplicate repeated path renders and query/hash-only changes;
returning to a previous path counts a new visit. Astro counts each document load.
Pending manual visits are bounded to the most recent 32 while the script loads;
a blocked/failed script discards them and leaves navigation usable. A full reload
is required to change an initialized provider. No custom conversion events or
user identity calls are added by the template.

## Collection boundaries

Template-authored pageviews exclude credentials, query strings, hash fragments,
form contents, account identifiers and email addresses. Titles in Google events
use the pathname rather than dynamic document titles. Initial referrers use only
the origin; subsequent SaaS referrers use the previous sanitized path. If a product
puts identifiers into path segments, adapt the path mapping before tracking them.

These guarantees describe the payloads Sextant constructs. The remotely loaded
provider can collect other data, including cookies, IP/network information,
performance or recording data and its own location/referrer fields. Cloudflare
and Clarity use provider-owned navigation. Google automatic collection depends
on its stream settings. This integration is not a consent manager, provider
sandbox or promise that all provider traffic is anonymized. Apply your product's
consent and privacy choices before calling the initializer; update the sample
privacy/cookie pages for your chosen providers.

## Acceptance

Run `pnpm test:analytics` for the disabled default and every provider. The isolated
Worker/Astro harness supplies fake public identifiers and Playwright intercepts
all provider script requests. It checks loader attributes, initialization,
manual pageviews, SPA navigation/return, no duplicate loaders, stripped sensitive
values, separate content-document navigation and blocked-script behavior.
Unit tests cover invalid configuration, development suppression, per-app values,
the content switch, safe URLs and the original Cloudflare SPA JSON regression.
Normal `pnpm test:e2e` also checks that both apps load no analytics by default.
CI runs the provider suite once, independently of the database provider.

These are **browser contract tests with provider doubles**, not evidence of live
dashboard receipt or vendor-internal collection. Before enabling a real site,
use your own provider project to verify one initial visit and one SPA navigation,
check payloads in the browser network panel, and confirm the dashboard receives
the expected counts. No hosted preview was opted into analytics during template
acceptance; supplying real IDs and reviewing provider settings remain owner tasks.

Local acceptance on 2026-11-25 passed format, lint, both app typechecks/builds,
171 unit tests, 27 default browser regressions and 20 provider-specific browser
checks across the six configurations. Delayed manual providers retain the original
route attribution; blocked providers leave navigation usable. Provider-specific
cases are skipped when their provider is disabled.

## Official sources

Verified on 2026-11-25:

- [Cloudflare Web Analytics](https://developers.cloudflare.com/web-analytics/get-started/)
- [Google SPA measurement](https://developers.google.com/analytics/devguides/collection/ga4/single-page-applications)
- [Google manual pageviews](https://developers.google.com/analytics/devguides/collection/ga4/views)
- [Umami tracker configuration](https://umami.is/docs/tracker-configuration)
- [Umami tracker functions](https://umami.is/docs/tracker-functions)
- [Plausible script installation](https://plausible.io/docs/plausible-script)
- [Plausible manual pageviews and initialization](https://plausible.io/docs/script-extensions)
- [Plausible URL/referrer stripping](https://plausible.io/docs/stop-tracking-utm-tags)
- [Clarity API](https://learn.microsoft.com/en-us/clarity/setup-and-installation/clarity-api)

PostHog is now an additional optional provider with its own explicit consent,
identity reset and conversion contract. The earlier pageview-only description
continues to apply to the original providers. See [PostHog](POSTHOG.md) for setup,
server consent, cross-origin linkage, delivery guarantees and acceptance limits.
