# Real Google authorization acceptance

## Session: 2026-11-26 (Asia/Shanghai)

Issue #23 passed real Google authorization acceptance on dedicated D1 staging.
The owner personally completed Google login and consent with their existing
account. Browser checks then verified the session, credits, logout protection
and repeat login. No new Google account was created.

Preflight observed Google disabled on all hosted environments and no dedicated
client credentials. The owner signed into Google Cloud and personally enabled
its mandatory two-step verification. This is an account-wide security setting;
the agent did not change it.

## Configuration and account impact

A separate Google Cloud project named **Sextant Staging** and web OAuth client
**Sextant Staging Web** were created. Existing Gemini projects were not modified.
The project's Billing page explicitly reported **no linked billing account**.
No paid trial, compute instance or billing association was configured.

The app remains External / Testing with one owner-designated test user. The
client's only registered redirect is:

`https://sextant-staging-saas.alluresocina.workers.dev/api/auth/callback/google`

The template uses Better Auth's default Google identity scopes (`openid`, `email`,
`profile`); it does not request Gmail or Drive access. Client credentials were
saved directly to the ignored primary `.env` under `STAGING_GOOGLE_CLIENT_*` and
installed as D1 staging Worker secrets. Values and account identity are omitted.
Production, PostgreSQL staging and ReleaseKit Google configuration was not changed.

## Hosted preflight

D1 staging was updated to the source verified by Sextant PR #138:
`24568582f4f406a3507bedeaa334fac6f901c9cd`. Migrations `0006` through `0011` were
applied, and dedicated queue/rate-limit bindings configured. The initial updated
Worker version was `c8a3d334-642d-4c75-b091-6b13c3e6d381`. After installing the
dedicated secrets, the accepted Worker version was
`8df74a8a-fe89-44ec-8b39-33a85e552cc4` at 100% traffic, deployed at
2026-11-26 03:54:46 UTC. The source revision did not change.

`/api/health` returned 200 with the expected staging revision. `/api/config`
returned `googleOAuth: true`. D1 staging has no Cron, and PostgreSQL staging's
previously paused Cron remains paused. This preserves the account's schedule
allocation while enabling the user-operated login acceptance.

Filtered live capture was started before opening the login page and received
safe request records. The browser was handed to the owner at `/login` with
**Continue with Google** available. The owner reported reaching the dashboard;
the browser and protected APIs independently confirmed the resulting session.
Capture was stopped after the repeat login checks.

## Evidence checklist

| Check                                      | Observed result                                                  |
| ------------------------------------------ | ---------------------------------------------------------------- |
| Owner authorization to run acceptance      | Granted on 2026-11-26                                            |
| Google Cloud login and required MFA        | Completed personally by owner                                    |
| Billing association                        | None, verified in Google Cloud                                   |
| Dedicated web client and exact callback    | Configured                                                       |
| External / Testing and owner test user     | Configured; one test user observed                               |
| Worker secrets installed                   | Completed; values omitted                                        |
| Deployed source revision and safe logging  | Verified                                                         |
| Public config enables Google               | True                                                             |
| Filtered live authentication capture       | Both callbacks and logout recorded; capture stopped              |
| Real consent and callback                  | Owner completed; token exchange, identity and session succeeded  |
| Browser session and protected dashboard    | Dashboard reached; session authenticated and email verified      |
| Initial credit grant                       | Exactly one signup entry, +10 credits; balance 10 and debt 0     |
| Logout rejects protected reads             | No session; entitlement/ledger 401; dashboard redirects to login |
| Re-login does not duplicate signup credits | Same account; unchanged signup entry and balance 10              |

## Browser observations

Times below are 2026-11-26 in Asia/Shanghai (UTC+08:00).

| Observed at | Result                                                                                                                                                                                                                                                     |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 12:04:37    | Initial `/api/auth/get-session` returned 200 with an authenticated, verified user. `/api/entitlement` and `/api/credits/ledger` returned 200. The ledger contained exactly one `signup` entry for +10 credits, balance 10 and debt 0.                      |
| 12:04:40    | UI **Log out** removed the browser session. `/api/auth/get-session` returned 200 with no user; entitlement and ledger each returned 401. Navigating to `/dashboard` redirected to `/login`.                                                                |
| 12:05:45    | **Continue with Google** returned directly to `/dashboard` using the existing consent. Session and protected reads returned 200. A private comparison confirmed the same application user; the ledger entry, its creation time and balance were unchanged. |

Only the comparison outcome is retained; the temporary identity-comparison
fingerprint was removed. No credit-consuming action or payment was run.

## Safe log references

| Flow             | Request reference                      | Observed stages                                                                              |
| ---------------- | -------------------------------------- | -------------------------------------------------------------------------------------------- |
| Initial callback | `3b33af7c-a7b5-49e5-9bcc-73d801f21636` | Token exchange, identity verification and session creation succeeded; callback returned 302. |
| Logout           | `b8e74286-3517-4f5d-ac77-e59b92d79e27` | Logout succeeded with 200.                                                                   |
| Repeat callback  | `a98fd1a2-5f90-4c04-8e9b-32c43048438a` | Token exchange, identity verification and session creation succeeded; callback returned 302. |

The filtered stage records identify the accepted staging source revision. Local
browser evidence contains only status codes, booleans, credit amounts and
timestamps. Public documentation is the sanitized acceptance record.

## Retained configuration and limits

The dedicated staging client stays enabled in External / Testing mode for
continued owner testing. The final deployment inspection confirmed zero staging
Cron schedules. The browser was returned to the owner on the authenticated
dashboard. This acceptance does not establish public production Google launch
readiness or hosted PostgreSQL Google acceptance. Each adopter must register
their own client/callback and repeat the flow on their deployment.

To disable the integration later, remove the dedicated staging Google Worker
secrets and deploy a reviewed default configuration, preserving the paused Cron
allocation. Confirm `googleOAuth: false`; remove ignored local credentials if
retiring the client. Existing application sessions have their own lifecycle;
disabling new Google sign-in is not a session-revocation operation. The Google
project/client can be retired separately when no longer needed. The owner's
account-wide MFA setting is independent of this project.

Use `pnpm -s auth:logs --config <staging-config>` as documented in
[the troubleshooting runbook](../OAUTH-TROUBLESHOOTING.md). Store only sanitized
stage records locally. Do not save raw authorization URLs, codes, state, cookies,
tokens, credentials, email addresses or identity screenshots. All hosted
acceptance criteria for #23 above have now been observed; PR #139 records closure.
