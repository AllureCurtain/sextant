# Configure origins and GitHub deployment

After guided creation and `deploy:setup`, use `pnpm project:launch` to connect an
independent product's two public origins, optional custom domains and GitHub
Actions settings. Preview is the default. Writing local configuration, setting
GitHub variables/secrets and enabling deployment are explicit separate actions.
Nothing in this command deploys a Worker, claims a domain or triggers a workflow.

## Prerequisites and preview

The product needs its committed `sextant.project.json`, its own GitHub `origin`,
configured Worker names/account/database bindings, and the generated deployment
gate in `.github/workflows/ci.yml`. Run `deploy:setup` first to replace placeholder
resource IDs. Use D1 or dedicated Hyperdrive/PostgreSQL as already configured;
this command never changes database providers or creates/moves resources.

Run the current template's command against the product directory:

```bash
pnpm project:launch --target ../northstar --repo YOUR_OWNER/northstar --saas-url https://app.example.com --content-url https://example.com --account-id YOUR_ACCOUNT_ID --custom-domains
```

Use your actual distinct HTTPS origins. Paths, credentials, query/hash values,
wildcards and custom ports are rejected. `--repo` must match the product's
GitHub origin. Preview reads local Git/configuration only; it does not contact
GitHub or Cloudflare and prints no credential values. The reviewed workflow must
consume the selected variables. Older exports need the corresponding CI changes
from [template updates](TEMPLATE-UPDATES.md) before configuring new analytics
inputs; the command refuses variables the local workflow does not reference.

Omit `--custom-domains` to configure existing `workers.dev` origins, or when your
custom domains are already managed through the dashboard. The command verifies
configuration shape and identity, not domain ownership, resource reachability or
credential permissions. Those require the hosted checks below.

## Review and write public configuration

Append `--write` to the preview command. Inspect the resulting Git diff:

- SaaS `vars.PUBLIC_SITE_URL` becomes the SaaS origin. This is the base for auth,
  recovery links, billing return URLs and origin checks.
- With `--custom-domains`, add an exact-host `custom_domain: true` route in SaaS
  JSONC and an equivalent `[[routes]]` entry in content TOML. Existing routes,
  owned resource IDs, variables and named environments remain intact. Existing
  inline content route arrays need manual conversion before the helper appends
  a route; it refuses ambiguous rewriting.
- GitHub's `CONTENT_SITE_URL` later becomes content's build-time `PUBLIC_SITE_URL`
  for canonicals/sitemaps, while `SAAS_SITE_URL` becomes `PUBLIC_SAAS_SITE_URL`
  for entry links and newsletter requests.

Local writes do not claim the domain. Review both files before committing; if a
filesystem write fails, inspect the local diff and retry only after fixing the
filesystem. There is no hidden deployment or remote rollback to perform.

For manual local production builds, export the two content variables explicitly:

```bash
PUBLIC_SITE_URL=https://example.com PUBLIC_SAAS_SITE_URL=https://app.example.com pnpm build:content
pnpm build:saas
```

On PowerShell, set these variables with `$env:PUBLIC_SITE_URL` and
`$env:PUBLIC_SAAS_SITE_URL` before the same pnpm commands. The tools themselves are
cross-platform Node/pnpm scripts.

## Configure GitHub Actions

Authenticate GitHub CLI for the product repository. Add `--github` to the reviewed
command. It verifies the remote repository's identity and active default `main`,
then sets `SEXTANT_DEPLOY_ENABLED=false` before changing the two origin variables.
It reads them back to verify the result. Unrelated variables and secret names are
preserved. It does not enable deployment or create a workflow run.

Optional public browser analytics values can be supplied in a dedicated file:

```dotenv
VITE_BROWSER_ANALYTICS_PROVIDER=google
VITE_GA_MEASUREMENT_ID=G-YOURSTREAM
PUBLIC_BROWSER_ANALYTICS_PROVIDER=none
```

Pass `--public-env /absolute/path/to/public-build.env`. Only the analytics keys in
the app `.env.example` files are accepted, excluding development opt-in. IDs and
HTTPS script URLs or origins are checked, including PostHog (`posthog` provider
with `PUBLIC_POSTHOG_PROJECT_TOKEN` / `VITE_POSTHOG_PROJECT_TOKEN`,
`PUBLIC_POSTHOG_HOST` / `VITE_POSTHOG_HOST`, and `PUBLIC_POSTHOG_HANDOFF_ORIGIN`).
Include the selected provider's required fields.
Unknown keys are refused; never use a general application `.env` here. These
values become **repository variables**, then the matching app's CI build inputs.
They are public browser configuration even if a provider calls an ID a token.
Changing them requires a new build. Omitted keys retain existing repository
values; set a provider explicitly to `none` to disable it.

Deployment needs only these GitHub **secrets**:

| Name                     | Requirement                                                                          |
| ------------------------ | ------------------------------------------------------------------------------------ |
| `CLOUDFLARE_API_TOKEN`   | Scoped deployment token for the selected account/resources                           |
| `CLOUDFLARE_ACCOUNT_ID`  | Must match the reviewed account                                                      |
| `DATABASE_MIGRATION_URL` | PostgreSQL only; direct migration connection with `sslmode=require` or `verify-full` |

Set those in your private process environment and add `--sync-secrets` together
with `--github`. Values are sent to `gh secret set` through stdin, never command
arguments, logs or generated files. Only these required names are uploaded.
Without `--sync-secrets`, you can configure them in GitHub separately.

Setup leaves deployment disabled, including when a later variable/secret write
fails. Correct the credential/permission issue and rerun the same setup. No broad
secret-file sync occurs. A refusal before any remote write leaves existing remote
settings untouched. If another operator changes the gate concurrently, check its
state before pushing main; these CLI operations are not a GitHub transaction.

## Worker secrets are separate

GitHub deployment secrets authorize build/deploy/migration. They do not configure
application authentication, payments, email, newsletters or model vendors.
`BETTER_AUTH_SECRET`, Stripe, OAuth and email keys remain **Worker runtime
secrets**. Set them for the intended SaaS Worker using interactive Wrangler secret
commands, for example:

```bash
pnpm --filter @sextant/saas exec wrangler secret put STRIPE_SECRET_KEY
pnpm --filter @sextant/saas exec wrangler secret put STRIPE_WEBHOOK_SECRET
```

Review the app's configured Worker name first. Use `--env` only for the intended
named environment. Keep Stripe in test mode until the owner elects to launch live
payments. `deploy:setup` preserves existing auth secrets and creates one only when
missing. Do not rotate an existing secret to solve an origin/configuration issue.

Uploading public build values as Worker secrets does not update browser bundles.
Uploading application runtime keys to GitHub alone does not populate Workers.
Never put private values behind a `VITE_` or `PUBLIC_` prefix.

## Enable future deployments explicitly

Commit the reviewed public configuration and workflow to a focused product PR,
verify its checks, and merge it to the product's main while deployment is disabled.
Bring the local product main to that same commit. Then run the original command
with `--enable-deploy` instead of `--write`, `--github` or `--sync-secrets`.
Supply the same `--public-env` if those values are part of the launch review.

The final action requires a clean checkout, already-written origins/routes, the
same local HEAD as GitHub main, matching repository variables and all required
secret **names**. It then enables the gate and reads it back. If verification
fails it attempts to disable it again; a failed rollback reports the need to
inspect the gate before another main push. GitHub does not reveal stored secret
values, so this cannot prove a token's validity, scope or database destination.

Enabling the gate does not dispatch CI. A subsequent reviewed main push runs the
deploy job after both regression jobs pass. Observe that deployment and both URL
checks. Do not label repository metadata validation as a successful deployment.

## Custom-domain activation and acceptance

Each desired hostname must belong to an active Cloudflare zone you control, in
the intended account. Workers Custom Domains map an entire exact hostname to the
Worker; they do not accept wildcard hostnames. The SaaS and content hostnames
must remain separate.

After reviewing the routes and provider callback changes, deploy through the
product's normal release process. Cloudflare creates the domain's DNS record and
certificate when the Custom Domain is attached. Alternatively use each Worker's
**Settings → Domains & Routes → Add → Custom Domain**, then keep configuration
and deployment choices consistent. Resolve existing DNS/domain conflicts with
the zone owner; this tool never deletes a record or transfers a hostname.

Verify all of the following on the actual domains:

1. HTTPS works with a valid certificate and the expected Worker responds. Both
   app roots return 200; SaaS `/api/health` reports the intended revision.
2. Content canonical URLs, sitemap and SaaS entry links use the new origins.
3. Sign-up/login/logout and recovery links use the SaaS origin. Existing cookies
   do not migrate between hostnames; a new login may be required.
4. Update Google/GitHub OAuth callbacks to the actual SaaS auth callback paths
   (`/api/auth/callback/google` and `/api/auth/callback/github`), and configure
   the provider's authorized origins. Real Google consent remains owner-run.
5. Stripe test webhook destination points to `/api/webhooks/stripe`; configure
   the matching Worker signing secret and verify the existing sandbox checkout
   and return flow before changing live payment settings.
6. The independent content newsletter can reach the configured SaaS URL. Its
   two public newsletter endpoints allow cross-origin POST without credentials;
   this does not grant cross-origin access to authenticated account APIs.
7. Review analytics/email allowed domains and public privacy/cookie copy for
   your selected services. Real inbox/dashboard receipt is separate acceptance.

Adding a custom domain does not automatically redirect `workers.dev`, `www` or
other aliases. Choose a canonical hostname and configure redirects deliberately.
A Workers Custom Domain serves one exact hostname. Do not disable the fallback
hostname until new-domain health, callbacks and rollback are understood.

To roll back an origin change, first disable the GitHub deployment gate, restore
the last reviewed origin/configuration in a product PR, and update provider
callbacks/webhooks consistently. Removing a route or DNS record is an explicit
owner operation; this command only adds intended routes and never tears down
existing domains, resources or schedules.

## Acceptance boundaries

Local tests exercise both config formats, preserved bindings/named environments,
preview-only CLI behavior, idempotent domain additions, strict origin/repository
checks, D1/PostgreSQL secret requirements, private stdin, public variable allowlists,
partial setup failure and the separate deployment gate. GitHub responses are
controlled doubles; no existing repository credentials or production domains are
changed by the test suite. The adopter must verify their actual domain, token
permissions, deployment and provider callbacks with their own resources.

Local acceptance on 2026-11-25 passed 18 focused configuration/CLI tests,
format/lint/typechecks, both app builds and the CLI build. The deployment help
page was also opened in a real browser and its corrected setup guidance verified.
The tests cover the separate enable step and rollback after failed gate readback.
No remote configuration operation was used during acceptance.

Sources checked on 2026-11-25:

- [TanStarter deployment](https://docs.tanstarter.dev/deployment)
- [Cloudflare Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)
- [GitHub CLI secret set](https://cli.github.com/manual/gh_secret_set)
