# Documentation

Start here for the current implementation. Historical acceptance reports record
what was tested at a particular revision; they are not the setup manual.

## Get started

| Goal                               | Guide                                                                                          |
| ---------------------------------- | ---------------------------------------------------------------------------------------------- |
| Create your own product            | [Project creation](PROJECT-CREATION.md)                                                        |
| Brand the apps and choose modules  | [Customization](CUSTOMIZATION.md), [capabilities and presets](CAPABILITIES.md)                 |
| Understand the code                | [Architecture](ARCHITECTURE.md), [repository rules](../AGENTS.md)                              |
| Run, test and deploy               | [Development](development.md)                                                                  |
| Configure environments and domains | [Deployment profiles](DEPLOYMENT-PROFILES.md), [launch configuration](LAUNCH-CONFIGURATION.md) |
| Adopt a newer template revision    | [Template updates](TEMPLATE-UPDATES.md)                                                        |
| Contribute or ask for help         | [Contributing](../CONTRIBUTING.md), [support](../SUPPORT.md), [security](../SECURITY.md)       |

## Product configuration

| Area                          | Guides                                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Plans, prices and payments    | [Commerce](COMMERCE.md), [payment modes](PAYMENT-MODES.md), [payment alerts](PAYMENT-ALERTS.md)                          |
| Private files and avatars     | [Storage](STORAGE.md), [profile avatars](PROFILE-AVATARS.md)                                                             |
| Accounts and OAuth            | [Development](development.md#account-lifecycle-and-private-browser-state), [OAuth diagnostics](OAUTH-TROUBLESHOOTING.md) |
| Public product pages and blog | [Public pages](PUBLIC-PAGES.md), [blog](BLOG.md), [SaaS public discovery](PUBLIC-SEO.md)                                 |
| Operations and recovery       | [Operations](OPERATIONS.md)                                                                                              |

## Content, SEO and growth

| Goal                                                      | Guide                                                                                |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| Check deployed crawler access and track AI citations      | [Discovery operations and optional BeatGEO](DISCOVERY-OPERATIONS.md)                 |
| Configure external reports and IndexNow proofs            | [Discovery tools](DISCOVERY-TOOLS.md)                                                |
| Run the reviewed local SEO/GEO tools                      | [OpenSEO, SEOnaut and GEOInflow](SEO-TOOL-OPERATIONS.md)                             |
| Understand SEO/GEO and measure outcomes                   | [SEO and GEO](SEO-GEO.md)                                                            |
| Review template selection evidence and external audits    | [Template selection review](TEMPLATE-SELECTION-REVIEW.md)                            |
| Prioritize template acquisition work from actual evidence | [Acquisition review and action register](ACQUISITION-REVIEW.md)                      |
| Customize the content hub                                 | [Content hub and reading](CONTENT-HUB.md)                                            |
| Publish, rename or withdraw content                       | [Content publishing](CONTENT-PUBLISHING.md), [editorial review](CONTENT-REVIEW.md)   |
| Choose browser analytics                                  | [Browser analytics](BROWSER-ANALYTICS.md)                                            |
| Measure template entry and local adoption                 | [Adoption measurement](ADOPTION-MEASUREMENT.md)                                      |
| Configure conversion measurement                          | [PostHog](POSTHOG.md)                                                                |
| Use an external editorial CMS                             | [Ghost](GHOST.md)                                                                    |
| Add a support chat bubble                                 | [Chatwoot and Crisp](CHAT.md)                                                        |
| Understand the growth scope                               | [Growth roadmap](GROWTH-ROADMAP.md), [Open SaaS comparison](OPEN-SAAS-COMPARISON.md) |

## Verification and evidence

Read the revision, environment, fixture/provider distinction and remaining gates
in each report before using it as evidence for your deployment.

| Area                                  | Reports                                                                                                                                                    |
| ------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Initial hosted and payment acceptance | [Phase one](PHASE-ONE-ACCEPTANCE.md), [hardening](HARDENING-ACCEPTANCE.md)                                                                                 |
| Database and backend behavior         | [Database](DATABASE-ACCEPTANCE.md), [backend](BACKEND-ACCEPTANCE.md), [default integrations](DEFAULT-INTEGRATION-ACCEPTANCE.md)                            |
| Authentication                        | [Email and recovery](AUTH-ACCEPTANCE.md), [Google](GOOGLE-ACCEPTANCE.md)                                                                                   |
| Scheduled monitor                     | [Observed schedule delivery](MONITORING-ACCEPTANCE.md)                                                                                                     |
| Jobs and optional services            | [AI](AI-ACCEPTANCE.md), [newsletter](NEWSLETTER-ACCEPTANCE.md), [hosted operations](HOSTED-OPERATIONS-ACCEPTANCE.md)                                       |
| Independent product adoption          | [Template adoption](TEMPLATE-ADOPTION-ACCEPTANCE.md), [portability](PORTABILITY-ACCEPTANCE.md), [portability evidence](evidence/portability-20261126.json) |
| Fresh local template setup case       | [Harbor Notes evidence](LOCAL-ADOPTION-CASE.md)                                                                                                            |
| PostHog, Ghost and Chatwoot           | [Growth provider acceptance](GROWTH-PROVIDER-ACCEPTANCE.md)                                                                                                |
| First-party product                   | [ReleaseKit adoption](RELEASEKIT-ADOPTION.md), [ReleaseKit validation](RELEASEKIT-VALIDATION.md)                                                           |

## Decisions, comparisons and history

- [Technical decisions](decisions.md): append-only design history; newer entries can supersede older choices.
- [Issue index](../TODO.md): active tasks and completed milestones.
- [TanStarter alignment](TANSTARTER-ALIGNMENT.md): comparison and adoption scope.
- [Open SaaS comparison](OPEN-SAAS-COMPARISON.md): fixed source reference and explicit comparison limits.
- [Owned-product brief](OWNED-PRODUCT.md): original product hypothesis; use the ReleaseKit reports for later observations.
- [Original scaffold plan](PLAN.md) and [build report](BUILD-REPORT.md): historical baseline, not current setup instructions.

For app-local entry points, see [content](../apps/content/README.md) and
[SaaS](../apps/saas/README.md). Shared package ownership is mapped in
[architecture](ARCHITECTURE.md#shared-packages).

- [Discovery tool acceptance](DISCOVERY-TOOLS-ACCEPTANCE.md): verified accounts, audits and remaining release gates.
