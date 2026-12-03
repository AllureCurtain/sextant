# Optional support chat

The SaaS app can show one Crisp or Chatwoot support widget. Both are external
services: a website visitor opens the bubble (bottom right by default), writes a
message and an operator replies from the provider's inbox. Sextant does not host
an agent inbox or connect Ghost memberships. The Astro content app is unaffected.

## Configuration

Set SaaS runtime values in `.dev.vars` locally or Worker variables for deployment:

| Variable                 | Default and behavior                                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `CHAT_PROVIDER`          | Empty: retain an existing valid `CRISP_WEBSITE_ID`, otherwise off. Explicit `none`, `crisp` or `chatwoot` selects one provider. |
| `CRISP_WEBSITE_ID`       | Public website UUID, only used for Crisp                                                                                        |
| `CHATWOOT_BASE_URL`      | HTTPS origin of the cloud or self-hosted inbox; no path, query or credentials                                                   |
| `CHATWOOT_WEBSITE_TOKEN` | Public website inbox token (not an API access token)                                                                            |
| `CHAT_POSITION`          | `right` or `left`; default `right`                                                                                              |
| `CHAT_INCLUDE_PATHS`     | Comma-separated route prefixes; default `/` includes all                                                                        |
| `CHAT_EXCLUDE_PATHS`     | Comma-separated route prefixes; default empty; exclusions win                                                                   |

`/docs` matches `/docs` and descendants, not `/docs-other`. Invalid provider,
origin, ID, token, position or path settings fail closed to `none`. Selecting
Chatwoot never falls back to a configured Crisp ID. `siteConfig.widgets.chat=false`
disables the integration UI entirely. Local development also requires the explicit
build variable `VITE_CHAT_IN_DEVELOPMENT=true` in `.env.local` or the build command;
it defaults to false. Use a dedicated test inbox when opting in locally.

For example, choose `CHAT_PROVIDER=chatwoot`, set the website inbox origin/token,
and set `CHAT_EXCLUDE_PATHS=/login,/signup,/settings`. The first permitted route
loads `/packs/js/sdk.js` once. Fresh excluded routes load no provider script; after
initialization, hidden routes hide/close the widget but its SDK remains loaded and
can retain provider connections. Hiding is a presentation setting, not network
consent. Reload after changing providers; runtime configuration can be cached for
60 seconds. No new server secrets or chat database migrations are needed.

## Anonymous conversation and account boundaries

The first release is anonymous. It never calls Chatwoot `setUser` or sends account
IDs, email addresses, names, billing or prompts automatically. A visitor can still
type personal information or complete fields configured by the provider. The
provider controls message storage, cookies, network traffic and inbox retention.
This is separate from PostHog analytics consent. Configure the provider's consent
and pre-chat behavior for the site before enabling it.

The widget stays hidden while authentication is unresolved. Each new document
starts a fresh conversation; reload does not resume prior support history. Sign-in,
sign-up, logout, account switch and account deletion through the app signal reset.
Other tabs receive a same-origin storage signal containing only a random marker,
then refresh auth and reset. Observed session identity changes also reset. This
favors isolation over preserving a conversation through login or reload.

Reset hides/closes immediately. Chatwoot creates a new frame; the adapter waits for
its `hasLoaded` indication because the SDK does not re-emit `chatwoot:ready` after
reset. Crisp stays hidden until `session:loaded` reports a different session after
reset. A failed reset stays hidden; a blocked script/configuration never prevents
navigation. Cross-tab signaling depends on browser storage; if blocked, each tab
still resets when its auth client observes the changed session. The provider inbox
retains prior conversations: resetting the browser is not deletion at the provider.

Verified identity association is intentionally not included. If added later, it
must use a private server endpoint, the provider's verification secret and a
reviewed field allowlist. Do not put an identity HMAC secret in public config or
use an unverified email as a trusted account identifier. Multi-channel inboxes,
bots, knowledge bases and email forwarding remain provider configuration.

## Acceptance

`pnpm test:chat` runs a fresh local Worker/database and controlled browser scripts.
It verifies default-off/invalid config, one selected provider, route visibility,
mobile fixture operation, signup/logout/another account and cross-tab isolation,
late script arrival, blocked script navigation and legacy Crisp loading. Unit
tests check provider validation and route boundaries. Fixture messages stay in
browser memory: they are not evidence of live delivery or real provider UI layout.

Before enabling a real inbox, use a dedicated test visitor to verify the actual
bubble on desktop/mobile, website-to-inbox delivery, an operator reply back to the
website, reload/logout/account switch in two tabs, provider cookies, CSP and
visibility settings. Record the service version, inbox, build revision and redacted
result. A real local Chatwoot 4.20.1 SDK/backend roundtrip and account isolation
are recorded in [provider acceptance](archive/GROWTH-PROVIDER-ACCEPTANCE.md), with
`pnpm test:chat:local` as the dedicated runner. A subsequent public HTTPS Chatwoot inbox and operator-dashboard roundtrip
passed under #169; its visitor app was local, so production-site CSP and other
browser policies remain separate. A real Crisp roundtrip remains unverified.

SDK behavior was checked against Chatwoot revision
`1c5d15ff30be1e7f77112e6248afce8e5bd74eec`, specifically
`app/javascript/entrypoints/sdk.js` and `app/javascript/sdk/IFrameHelper.js`.
Crisp reset, visibility, position and session events follow
`https://docs.crisp.chat/guides/chatbox-sdks/web-sdk/dollar-crisp/` (checked 2026-11-27).
SDKs load only from the configured provider; no vendor source is copied into this
repository and no Chatwoot server is bundled.
