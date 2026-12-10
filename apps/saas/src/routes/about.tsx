import { siteConfig } from "@sextant/site-config";
import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "#/components/site-header";
import { isTemplateSite } from "#/lib/site-mode";

export const Route = createFileRoute("/about")({ component: About });

function About() {
  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in mx-auto w-full max-w-2xl flex-1 px-4 py-16 sm:px-6">
        <h1 className="display-type rise text-3xl font-extrabold text-ink-1 sm:text-4xl">
          About {siteConfig.brand.name}
        </h1>
        <div className="mt-8 space-y-5 leading-relaxed text-ink-2">
          {isTemplateSite ? (
            <>
              <p>
                {siteConfig.brand.name} is an MIT-licensed, open-source SaaS starter for Cloudflare
                Workers. It combines an Astro public content site with a TanStack Start and Hono
                SaaS app. The two applications share public configuration and deploy independently.
              </p>
              <h2 className="display-type pt-5 text-xl font-bold text-ink-1">
                When the template fits
              </h2>
              <p>
                Choose it when you want Cloudflare hosting, individual accounts, Stripe billing,
                private files and a public content site with its own release cycle. The SaaS app
                selects D1 or PostgreSQL for accounts and business data; the content app does not
                import authentication or billing services.
              </p>
              <p>
                Publish local content without a CMS, or configure external Ghost publishing. PostHog
                analytics and Chatwoot support chat are optional. Enabling these services requires
                their own accounts or instances; Sextant does not host them for you.
              </p>
              <h2 className="display-type pt-5 text-xl font-bold text-ink-1">
                Trade-offs to consider
              </h2>
              <p>
                This is a developer template, not a managed website service. You maintain two
                application deployments, provider configuration, content and your own launch checks.
                PostgreSQL support does not make the Cloudflare runtime portable, and switching
                databases does not transfer existing data.
              </p>
              <p>
                If you require Next.js on Vercel, built-in organization workspaces or seat-based
                billing, choose a starter with those features or budget for additional development.
                Search indexing and AI recommendations are external outcomes, not template features
                that can be guaranteed.
              </p>
              <h2 className="display-type pt-5 text-xl font-bold text-ink-1">License and costs</h2>
              <p>
                No template purchase or demo subscription is required. Preserve the MIT license and
                copyright notices, and review THIRD_PARTY_NOTICES.md for dependencies and recorded
                exceptions. Your domain, hosting usage, email, payments and other enabled providers
                have their own costs and terms.
              </p>
              <p>
                <Link
                  to="/docs"
                  data-template-action="setup"
                  className="font-semibold text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
                >
                  Follow the project creation guide
                </Link>
                {siteConfig.contact.github && (
                  <>
                    {" or "}
                    <a
                      href={siteConfig.contact.github}
                      data-template-action="source"
                      className="font-semibold text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
                    >
                      inspect the source and dated acceptance records
                    </a>
                  </>
                )}
                . Verify your own configuration before launching.
              </p>
            </>
          ) : (
            <p>{siteConfig.seo.saasDescription}</p>
          )}
        </div>
      </main>
    </div>
  );
}
