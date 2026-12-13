import { createFileRoute } from "@tanstack/react-router";
import { Code, DocsPageIntro, SectionHeading } from "./index";

export const Route = createFileRoute("/docs/deployment")({
  component: DocsDeployment,
});

function DocsDeployment() {
  return (
    <div className="min-w-0 max-w-3xl">
      <DocsPageIntro
        kicker="Documentation"
        title="Deployment"
        blurb="deploy:setup, wrangler deploy, GitHub Actions CI/CD, and promoting dev → staging → prod."
      />

      <section className="mt-14">
        <SectionHeading id="deploy-setup">First deploy: deploy:setup</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          The repo ships a first-deploy CLI in{" "}
          <code className="font-mono text-xs">packages/deploy-cli</code>. It provisions D1/R2/KV,
          provisions job queues, patches the selected bindings, applies migrations, synchronizes a
          missing auth signing secret, builds and deploys both apps. Run it from the repo root;{" "}
          <code className="font-mono text-xs">--dry-run</code> previews every step.
        </p>
        <div className="mt-4">
          <Code>{`pnpm deploy:setup --name northstar --subdomain YOUR_SUBDOMAIN --account-id YOUR_ACCOUNT_ID --dry-run
# Review the plan, then run the same command without --dry-run.`}</Code>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Resource provisioning alone is not a complete deploy. Follow docs/development.md for
          PostgreSQL/Hyperdrive, job queues, runtime secrets, required rate limiters and recovery.
          The setup command will report quota or configuration failures for you to resolve.
        </p>
        <div className="mt-4">
          <Code>{`pnpm ops:check --url https://YOUR_SAAS_HOST --ready --requests 1
# Export the matching OPS_TOKEN in the tooling environment first.`}</Code>
        </div>
      </section>

      <section className="mt-14">
        <SectionHeading id="wrangler-deploy">wrangler deploy</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Each app deploys on its own to{" "}
          <code className="font-mono text-xs">&lt;app&gt;.&lt;subdomain&gt;.workers.dev</code> (or a
          custom domain). The SaaS app uses{" "}
          <code className="font-mono text-xs">wrangler.jsonc</code>; the content app uses{" "}
          <code className="font-mono text-xs">wrangler.toml</code>.
        </p>
        <div className="mt-4">
          <Code>{`pnpm build
pnpm db:migrate:remote
pnpm jobs:setup
pnpm deploy:saas
pnpm deploy:content`}</Code>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Before the first SaaS deploy, set{" "}
          <code className="font-mono text-xs">vars.PUBLIC_SITE_URL</code> in{" "}
          <code className="font-mono text-xs">wrangler.jsonc</code> to the deployed URL and paste
          the real D1 <code className="font-mono text-xs">database_id</code> — neither is a secret,
          and wrangler does not reliably interpolate env vars into{" "}
          <code className="font-mono text-xs">database_id</code>.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading id="ci-cd">CI/CD via GitHub Actions</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          <code className="font-mono text-xs">.github/workflows/ci.yml</code> runs the same gates as
          local development: format check, lint, typecheck, unit tests, and a build of both apps. On
          push to <code className="font-mono text-xs">main</code> it deploys each app and verifies
          the deployed URL returns 200. Generated projects require the explicit deployment gate; PRs
          run checks without preview deployments.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Required GitHub secrets for the deploy job:{" "}
          <code className="font-mono text-xs">CLOUDFLARE_API_TOKEN</code> and{" "}
          <code className="font-mono text-xs">CLOUDFLARE_ACCOUNT_ID</code>, plus the app secrets (
          <code className="font-mono text-xs">BETTER_AUTH_SECRET</code>,{" "}
          <code className="font-mono text-xs">STRIPE_*</code>,{" "}
          <code className="font-mono text-xs">RESEND_API_KEY</code>, …) configured as Worker
          secrets.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading id="launch-configuration">
          Product origins and repository setup
        </SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          After resource setup, project:launch previews separate SaaS and content origins. Explicit
          flags write custom-domain routes, configure GitHub variables and sync deployment
          credentials. A separate final command enables future main deployments. Application keys
          remain Worker runtime secrets. Follow docs/LAUNCH-CONFIGURATION.md for domain ownership,
          callback changes and hosted acceptance.
        </p>
      </section>

      <section className="mt-14">
        <SectionHeading id="environment-promotion">Environment promotion</SectionHeading>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Keep three environments with separate bindings and secrets:
        </p>
        <ul className="mt-3 list-disc space-y-2 pl-5 text-sm leading-relaxed text-ink-2">
          <li>
            <strong className="font-medium text-ink-1">dev</strong> — local wrangler +
            <code className="font-mono text-xs"> .dev.vars</code>. Local D1/KV/R2, Stripe test keys,
            use the local test email provider; external mail needs explicit provider configuration.
          </li>
          <li>
            <strong className="font-medium text-ink-1">staging</strong> — a second Worker name (e.g.{" "}
            <code className="font-mono text-xs">sextant-saas-staging</code>) with its own D1
            database and R2 bucket, still on Stripe test keys. Use the documented staging commands;
            the default workflow does not deploy a staging branch.
          </li>
          <li>
            <strong className="font-medium text-ink-1">prod</strong> — the main Worker. Promote by
            merging to <code className="font-mono text-xs">main</code>; CI deploys and smoke-checks.
            Switch Stripe to live keys only when the site owner is ready.
          </li>
        </ul>
        <p className="mt-3 text-sm leading-relaxed text-ink-2">
          Every environment needs its own <code className="font-mono text-xs">PUBLIC_SITE_URL</code>
          , <code className="font-mono text-xs">database_id</code>, and webhook endpoints (Stripe
          and Google OAuth redirect URIs included).
        </p>
      </section>
    </div>
  );
}
