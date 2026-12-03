# Hosted OAuth verification and diagnostics

Real Google consent requires the owner to use their existing Google account on
the deployed Cloudflare site. Dedicated D1 staging acceptance passed on 2026-11-26;
the observed evidence is in [the Google acceptance ledger](archive/GOOGLE-ACCEPTANCE.md). No new
Google account is required. Isolated CI acceptance remains enabled.

## Configure the deployed site

1. Set the deployed SaaS origin as `PUBLIC_SITE_URL` in its Worker configuration.
   Use an HTTPS origin without a trailing slash or path.
2. Configure a Google web OAuth client. Register the exact redirect URI
   `<SAAS_ORIGIN>/api/auth/callback/google`; the scheme, host and path must match.
   When the Google project is in Testing mode, authorize the owner's existing
   Google account as a test user. Basic sign-in uses the provider's identity,
   email and profile scopes.
3. Store `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` as Worker secrets.
   Local values belong in ignored configuration only. For isolated staging use
   the `STAGING_GOOGLE_CLIENT_*` fields and explicit `--google` profile described
   in [development](development.md).
4. Build and deploy. `/api/health` reports the environment and source revision;
   `/api/config` must report `googleOAuth: true`. The Google button stays disabled
   while credentials are absent.

## Observe a manual test

Start the filtered live log stream before clicking Google:

```bash
pnpm -s auth:logs
# Dedicated staging instead:
pnpm -s auth:logs --staging
# A different saved Worker configuration:
pnpm -s auth:logs --config /absolute/path/wrangler.jsonc
```

Sign in from `/login`, grant or decline consent, and observe the resulting
dashboard or retryable error. A callback error page shows `Reference: <UUID>`.
The same UUID is the callback response's `X-Request-Id` and the server log's
`requestId`. Failed authorization initiation also shows the response reference
when the server was reached; a network failure can have no server reference.

The stream is live, not historical. Start it before the test. To save sanitized
records, redirect it into `.sextant.local/oauth.jsonl`, then search that file for
the displayed UUID. `--reference <UUID>` filters live records for a known request;
it cannot retrieve an earlier attempt.

Ordinary SaaS and generated staging configurations enable persisted application
console logs at full sampling. They disable automatic invocation records and
traces, and redact query strings to avoid retaining credential-bearing request
URLs. Redeploy after changing these settings; they cannot recover older records.
For a historical attempt, open the deployed SaaS Worker in Cloudflare, go to
**Observability → Logs**, select the test's time range, and search the console
message for its `requestId`. Match `component: auth`, the request UUID, environment
and revision. Cloudflare's retention window and account limits still apply; keep
the filtered local capture for durable evidence when needed.
Cloudflare currently documents three days of retention on Workers Free and
seven days on Workers Paid; see [Workers Logs](https://developers.cloudflare.com/workers/observability/logs/workers-logs/).

A fresh authorization attempt and its callback have distinct request ids: each
id correlates the events within that HTTP request. OAuth state is never used as
a log reference.

Verify the dashboard, session and initial credit grant; log out and check that
protected routes deny access. Re-login and verify that the signup credit grant
is not duplicated. A `session_created` event proves the server persisted a
session; a callback redirect alone does not prove the browser retained its cookie.

## Interpret the records

Records contain environment, revision, provider, request id, stage, outcome and
an optional safe code/status. Google token exchange and identity verification
emit their own started/success/failure records. Session creation is explicit.

| Stage            | Meaning and next check                                                                                                                                                                                                                                                |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `authorization`  | The app initiated sign-in. Check configured credentials; `access_denied` means consent was declined. If Google rejects the redirect before returning to the app, inspect Google's visible error and compare the registered callback.                                  |
| `state`          | The callback failed state validation. Check the originating browser, cookie availability, expiry and replay.                                                                                                                                                          |
| `token_exchange` | Google did not accept the authorization-code exchange. Check the client's secret, exact callback and whether the code was already consumed.                                                                                                                           |
| `identity`       | The identity token was rejected or its verifier was unavailable. `invalid_identity_token` covers signature, issuer, audience, nonce and expiry validation. `identity_verification_unavailable` indicates a verifier exception, such as signing-key retrieval failure. |
| `profile`        | The provider profile or required verified email could not be resolved. Check the preceding identity event first.                                                                                                                                                      |
| `session`        | The account/session could not be persisted or linked. Check D1 migrations and account-linking policy.                                                                                                                                                                 |
| `callback`       | Callback parameters or destination were invalid. Check the registered client and originating request.                                                                                                                                                                 |
| `logout`         | Sign-out response. Confirm that a subsequent protected request is denied.                                                                                                                                                                                             |
| `request`        | Unclassified HTTP or server failure. Correlate the revision and earlier stage events; provider payloads are deliberately omitted.                                                                                                                                     |

Keep sanitized evidence only: revision, environment, timestamps, request ids,
safe outcomes, and whether the browser reached the dashboard and logged out.
`auth:logs` selects only allowlisted application authentication fields and
discards Wrangler's raw request envelope, exceptions and other console messages.
Raw `wrangler tail --format json` output can include callback URLs with codes or
state, even when application logs are safe; do not save that raw stream as shared
evidence. Never capture credentials or identity screenshots.

After a dedicated staging test, restore default secrets and redeploy as described
in [authentication acceptance](archive/AUTH-ACCEPTANCE.md). Mark #23 complete only after
the owner's actual Google login, session and logout have been observed.
