# Authentication acceptance

## Email and recovery (#22)

The isolated `pnpm test:auth:email` gate uses actual Worker HTTP routes, D1
and the private R2 mailbox. It checks required verification, no premature
session, welcome/verification messages, invalid and expired verification,
reset enumeration behavior, foreign callback rejection, expired and one-time
reset tokens, password replacement and old-session revocation. Browser checks
cover signup, link completion, recovery, password confirmation and forms before
hydration. Provider failures have unit coverage; raw error bodies are never logged.

Verification is idempotent after the account is verified; following it again
does not issue a session. Password-reset tokens are one-time.

### Hosted delivery prerequisites

Use a dedicated test Resend account/key and a designated test inbox. A personal
daily-use account is unnecessary. The sender can be either:

- `Sextant <onboarding@resend.dev>` with the inbox associated with that dedicated
  test Resend account. This default test sender requires no custom sender domain.
- An address on a verified custom Resend domain with the designated test inbox.

Save `STAGING_RESEND_API_KEY`, `STAGING_EMAIL_FROM` and
`STAGING_EMAIL_TEST_RECIPIENT` in the primary ignored `.env` only.
`pnpm staging:email:check` sends no messages. It validates configuration only
for the default test sender; key validity and recipient ownership remain
unverified. For a custom sender it checks the verified domain through Resend.
See `docs/development.md` for explicit activation and rollback commands.

Official Resend event-simulation recipients, such as `delivered@resend.dev`,
can check provider events but cannot prove inbox receipt or authentication-link
completion. Keep #22 open after a simulator-only run.

With the email profile deployed, register the designated address through
staging `/signup`, observe the welcome and verification messages in that inbox,
complete verification and sign in. Request recovery through `/forgot-password`,
observe the reset message, replace the password and verify the old password
and sessions no longer work. Confirm a second use of the reset link fails.
Do not register other email addresses while this acceptance profile is active.

Record only revision, environment, timestamps, message category, provider id,
provider delivery status, observed receipt, link completion and login/logout
outcomes in a sanitized local result. Provider acceptance alone is not proof of
inbox receipt. Do not record addresses, links, tokens, cookies or raw messages
in shared evidence. Keep screenshots/traces disabled around credentials.

Restore default staging secrets and redeploy after the run. Confirm
verification is optional again and the private mailbox is selected. No
public-preview resource or credential is changed.

### Current evidence boundary

Code and isolated tests can be delivered independently of hosted acceptance.
On 2026-11-22 the email implementation passed 30 unit tests, the 12 existing
Worker integration tests, 13 existing browser regressions, 4 email HTTP tests,
2 email browser tests, formatting, lint, typecheck and both builds. Recovery
login now opens the protected document with the newly issued cookie to avoid
racing a cached anonymous session after email verification.

Real Resend delivery has not been claimed: the required staging sender, key
and designated inbox were not configured when this work began. Keep #22 open
until provider delivery, inbox receipt and completed links are observed.

## Google sign-in (#23)

Real Google consent is deferred at the owner's request. The owner will deploy
the template to their Cloudflare account and use their existing Google account
for manual verification. No account registration is part of the remaining work.
See [hosted OAuth diagnostics](OAUTH-TROUBLESHOOTING.md) for safe support
references, stage records and the filtered log command.

`pnpm test:auth:google` uses Google's profile mapping with local authorization,
token and signing-key endpoints. A production callback wrapper invokes Better
Auth's identity-token verifier before mapping the Google profile; the installed
adapter previously decoded the code-exchange token without this check.
The actual callback checks state, PKCE and RS256 identity tokens. HTTP tests cover login, verified identity,
one signup grant across re-login, logout, replayed callback, denied consent,
invalid state and invalid signature/audience/issuer/expiry. Browser tests cover
the Google button, controlled consent, dashboard and logout, plus denied consent
returning to a usable login form. Normal browser regressions check both
unconfigured Google buttons remain disabled.

The local provider cannot be enabled on a hosted or non-test Worker. It adds no
application endpoint and uses only generated local credentials. It proves
application callback behavior, not real Google client configuration or consent.

### Hosted consent and rollback

Create a dedicated Google web OAuth client for staging. Set the exact callback
documented in `docs/development.md`, configure its consent screen and designate
a consenting test user. Store credentials only as `STAGING_GOOGLE_CLIENT_ID`
and `STAGING_GOOGLE_CLIENT_SECRET` in the primary ignored `.env`. Run the
preflight, map secrets and deploy using the explicit `--google` profile.

Open staging `/login`, select Google and let the designated user complete
provider authentication and consent. Observe the dashboard, verified session
and initial credit grant. Log out, confirm the protected dashboard denies
access, then re-login and confirm the signup grant is not duplicated.
Do not record passwords, authorization codes, token URLs, session cookies or
identifying screenshots. Keep only environment/revision, timestamps and
sanitized outcome booleans. No real Google success is claimed before this run.

Clear acceptance secrets and deploy the default staging profile afterward.
Verify `googleOAuth=false` and disabled buttons. The public preview is unchanged.
The dedicated Google client credentials were absent when implementation began;
keep #23 open until actual consent, session and logout have been observed.

### Isolated Google evidence (2026-11-22)

The combined implementation passed 38 unit tests, 12 existing Worker
integration tests, 14 general browser regressions, 4 email HTTP tests and
2 email browser tests, plus 7 Google HTTP tests and 2 Google browser tests.
Formatting, lint, typecheck and both builds passed. This includes rejecting
invalid identity-token signature, audience, issuer and expiry through the
same verification wrapper used in hosted Google callbacks. Authentication
diagnostics discard raw messages and provider payloads.
