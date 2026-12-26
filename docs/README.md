# Documentation

Sextant's documentation is organized by reader intent. Follow **Track 1** to scaffold, customize, and launch your first project, then jump to the track you need.

## Track 1: Start & Ship (Read first)

| Goal                                      | Guide                                           |
| ----------------------------------------- | ----------------------------------------------- |
| Quick-start onboarding & architecture     | [START.md](../START.md)                         |
| Create your own independent product       | [Project creation](PROJECT-CREATION.md)         |
| Customize branding, menus, and themes     | [Customization](CUSTOMIZATION.md)               |
| Understand apps, packages, and boundaries | [Architecture](ARCHITECTURE.md)                 |
| Configure production domains and secrets  | [Launch configuration](LAUNCH-CONFIGURATION.md) |

## Track 2: Core Product Capabilities

| Area                                     | Guide                                       |
| ---------------------------------------- | ------------------------------------------- |
| Capability presets and feature switches  | [Capabilities and presets](CAPABILITIES.md) |
| Admin console, L3 approvals & governance | [Admin console & governance](ADMIN.md)      |
| `sextant-admin` CLI & Dual-Plane MCP     | [CLI and MCP reference](MCP-CLI.md)         |
| Plans, credits, Stripe & Paykeel billing | [Commerce](COMMERCE.md)                     |
| Stripe test vs. live payment modes       | [Payment modes](PAYMENT-MODES.md)           |
| Durable Discord & Feishu payment alerts  | [Payment alerts](PAYMENT-ALERTS.md)         |
| Private R2 file storage & avatars        | [Storage](STORAGE.md)                       |

## Track 3: Content, SEO/GEO & Optional Growth

| Goal                                   | Guide                                       |
| -------------------------------------- | ------------------------------------------- |
| Understand two-origin SEO/GEO setup    | [SEO and GEO](SEO-GEO.md)                   |
| Public SaaS metadata, sitemap & blog   | [SaaS public discovery](PUBLIC-SEO.md)      |
| Publish, rename, or withdraw guides    | [Content publishing](CONTENT-PUBLISHING.md) |
| Content hub covers, RSS & navigation   | [Content hub](CONTENT-HUB.md)               |
| Optional build-time Ghost CMS import   | [Ghost](GHOST.md)                           |
| Optional PostHog conversion analytics  | [PostHog](POSTHOG.md)                       |
| Optional browser analytics providers   | [Browser analytics](BROWSER-ANALYTICS.md)   |
| Optional Chatwoot / Crisp support chat | [Chatwoot and Crisp](CHAT.md)               |

## Track 4: Operations, Upgrades & Maintenance

| Area                                     | Guide                                             |
| ---------------------------------------- | ------------------------------------------------- |
| Local dev, testing, migrations & deploys | [Development](development.md)                     |
| Reusable Cloudflare deployment profiles  | [Deployment profiles](DEPLOYMENT-PROFILES.md)     |
| Queues, Cron maintenance & recovery      | [Operations](OPERATIONS.md)                       |
| Hosted Google / GitHub OAuth debugging   | [OAuth troubleshooting](OAUTH-TROUBLESHOOTING.md) |
| External SEO/GEO diagnostic tools        | [Discovery tools](DISCOVERY-TOOLS.md)             |
| Deployed discovery audits & checks       | [Discovery operations](DISCOVERY-OPERATIONS.md)   |
| Adopt newer upstream Sextant revisions   | [Template updates](TEMPLATE-UPDATES.md)           |

## Reference & Archive

- [Changelog](../CHANGELOG.md): release history and unreleased changes in Keep a Changelog format.
- [Technical decisions](decisions.md): append-only log of architecture and stack choices (December 2026+; pre-December 2026 entries are in [archive/decisions-2026-11.md](archive/decisions-2026-11.md)).
- **Historical plans, reviews & acceptance ledgers ([`docs/archive/`](archive/))**: original scaffold plan ([PLAN.md](archive/PLAN.md)), build report ([BUILD-REPORT.md](archive/BUILD-REPORT.md)), starter comparisons and reviews ([TEMPLATE-SELECTION-REVIEW.md](archive/TEMPLATE-SELECTION-REVIEW.md), [ACQUISITION-REVIEW.md](archive/ACQUISITION-REVIEW.md), [TANSTARTER-ALIGNMENT.md](archive/TANSTARTER-ALIGNMENT.md), [OPEN-SAAS-COMPARISON.md](archive/OPEN-SAAS-COMPARISON.md), [CONTENT-REVIEW.md](archive/CONTENT-REVIEW.md)), local adoption walkthrough ([LOCAL-ADOPTION-CASE.md](archive/LOCAL-ADOPTION-CASE.md)), development acceptance logs ([DEVELOPMENT-ACCEPTANCE-NOTES.md](archive/DEVELOPMENT-ACCEPTANCE-NOTES.md)), and dated staging/provider verification ledgers.
