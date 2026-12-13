import { createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "#/components/site-header";
import { Mail, MessageSquare, Github, ExternalLink } from "lucide-react";
import { publicContactLinks, siteConfig } from "@sextant/site-config";

export const Route = createFileRoute("/contact")({ component: Contact });

const CHANNELS = publicContactLinks(siteConfig).map((link) => ({
  icon: link.url.startsWith("mailto:")
    ? Mail
    : link.label === "GitHub"
      ? Github
      : link.label === "Discord"
        ? MessageSquare
        : ExternalLink,
  title: link.label,
  description: link.url.startsWith("mailto:") ? siteConfig.contact.email : `Visit ${link.label}`,
  href: link.url,
}));

function Contact() {
  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in mx-auto w-full max-w-2xl flex-1 px-4 py-16 sm:px-6">
        <h1 className="display-type rise text-3xl font-extrabold text-ink-1 sm:text-4xl">
          Get in touch
        </h1>
        <p className="mt-4 text-base leading-relaxed text-ink-2">
          {CHANNELS.length || siteConfig.contact.securityEmail
            ? `Questions about ${siteConfig.brand.name}? Reach out through these channels.`
            : "Contact details have not been published yet."}
        </p>
        <div className="mt-10 grid gap-4">
          {CHANNELS.map((c) => (
            <a
              key={c.title}
              href={c.href}
              className="glass-surface group flex items-center gap-4 rounded-[22px] p-5 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-md"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-accent-soft text-ink-1">
                <c.icon className="h-5 w-5" />
              </div>
              <div>
                <p className="font-semibold text-ink-1">{c.title}</p>
                <p className="text-sm text-ink-3">{c.description}</p>
              </div>
              <span
                aria-hidden="true"
                className="ml-auto text-ink-3 transition-[transform,color] duration-150 group-hover:translate-x-0.5 group-hover:text-coral-600 dark:group-hover:text-coral-500"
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
              className="font-semibold text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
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
