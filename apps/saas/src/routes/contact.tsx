import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "#/components/site-header";
import { Mail, MessageSquare, Github } from "lucide-react";
import { siteConfig } from "@sextant/site-config";

export const Route = createFileRoute("/contact")({ component: Contact });

const CHANNELS = [
  {
    icon: Mail,
    title: "Email",
    description: siteConfig.contact.email,
    href: siteConfig.contact.email ? `mailto:${siteConfig.contact.email}` : null,
  },
  {
    icon: MessageSquare,
    title: "Discord",
    description: "Join the community",
    href: siteConfig.contact.discord,
  },
  {
    icon: Github,
    title: "GitHub",
    description: "Open an issue or PR",
    href: siteConfig.contact.github,
  },
].filter((channel): channel is typeof channel & { href: string } => channel.href !== null);

function Contact() {
  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in mx-auto w-full max-w-2xl flex-1 px-4 py-16">
        <p className="rise label-caps text-signal">Contact</p>
        <h1 className="rise stagger-1 mt-3 text-3xl font-semibold tracking-tight text-ink-1 sm:text-4xl">
          Get in touch
        </h1>
        <p className="mt-4 text-ink-2">
          {CHANNELS.length || siteConfig.contact.securityEmail
            ? `Questions about ${siteConfig.brand.name}? Reach out through these channels.`
            : "Contact details have not been published yet."}
        </p>
        <div className="mt-10 grid gap-4">
          {CHANNELS.map((c) => (
            <a
              key={c.title}
              href={c.href}
              className="group flex items-center gap-4 rounded-xl border border-border bg-panel p-5 shadow-xs transition-all duration-150 hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-accent-soft text-accent-600">
                <c.icon className="h-5 w-5" />
              </div>
              <div>
                <p className="font-medium text-ink-1">{c.title}</p>
                <p className="text-sm text-ink-3">{c.description}</p>
              </div>
              <span
                aria-hidden="true"
                className="ml-auto text-ink-3 transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-signal"
              >
                →
              </span>
            </a>
          ))}
        </div>
        {siteConfig.contact.securityEmail && (
          <p className="mt-8 text-sm text-ink-3">
            For security issues, email{" "}
            <a
              className="font-medium text-accent-700 underline decoration-accent-200 underline-offset-2 transition-colors hover:text-accent-800"
              href={`mailto:${siteConfig.contact.securityEmail}`}
            >
              {siteConfig.contact.securityEmail}
            </a>{" "}
            instead of posting publicly.
          </p>
        )}
      </main>
    </div>
  );
}
