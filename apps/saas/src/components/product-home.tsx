import { capabilities, siteConfig, visibleSiteLinks } from "@sextant/site-config";
import { Link } from "@tanstack/react-router";
import { SiteHeader } from "./site-header";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { SIGNUP_CREDITS } from "#/config/entitlements";

/** A neutral starting page for adopted products; all copy follows public configuration. */
export function ProductHome() {
  const features = [
    { title: "Your account", description: "Sign in to manage your profile and preferences." },
    ...(capabilities.apiKeys
      ? [{ title: "API access", description: "Manage personal API keys from your account." }]
      : []),
    ...(capabilities.files
      ? [
          {
            title: "Private files",
            description: "Keep uploaded files in your account's private storage.",
          },
        ]
      : []),
    ...(capabilities.ai
      ? [
          {
            title: "AI workspace",
            description: "Create and save results with the configured AI tools.",
          },
        ]
      : []),
    ...(capabilities.credits
      ? [
          {
            title: "Usage credits",
            description: `Start with ${SIGNUP_CREDITS} credits and track your usage.`,
          },
        ]
      : []),
    ...(capabilities.billing
      ? [
          {
            title: "Flexible plans",
            description: "Compare available plans and manage your subscription.",
          },
        ]
      : []),
  ];
  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-20 sm:px-6">
        <p className="text-sm font-medium text-accent-700">{siteConfig.brand.name}</p>
        <h1 className="mt-4 max-w-3xl text-4xl font-semibold tracking-tight text-ink-1 sm:text-6xl">
          {siteConfig.brand.tagline}
        </h1>
        <p className="mt-6 max-w-2xl text-lg text-ink-2">{siteConfig.seo.saasDescription}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link
            to="/signup"
            className="rounded-lg bg-accent-900 px-5 py-3 text-sm font-medium text-on-accent"
          >
            Get started
          </Link>
          {capabilities.billing && (
            <Link
              to="/pricing"
              className="rounded-lg border border-border px-5 py-3 text-sm font-medium"
            >
              View plans
            </Link>
          )}
        </div>
        <div className="mt-16 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((feature) => (
            <Card key={feature.title}>
              <CardHeader>
                <CardTitle>{feature.title}</CardTitle>
              </CardHeader>
              <CardContent className="text-sm text-ink-2">{feature.description}</CardContent>
            </Card>
          ))}
        </div>
      </main>
      <footer className="border-t border-border px-4 py-8">
        <nav
          aria-label="Footer navigation"
          className="mx-auto flex max-w-5xl flex-wrap gap-6 text-sm"
        >
          {visibleSiteLinks(siteConfig.navigation.footer, siteConfig).map((link) => (
            <Link key={link.to} to={link.to}>
              {link.label}
            </Link>
          ))}
        </nav>
      </footer>
    </div>
  );
}
