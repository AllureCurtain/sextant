import { siteConfig } from "@sextant/site-config";
import { createFileRoute } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { SiteHeader } from "#/components/site-header";

export const Route = createFileRoute("/showcase")({ component: Showcase });

type Site = {
  name: string;
  description: string;
  tags: string[];
  gradient: string;
};

const SITES: Site[] = [
  {
    name: "Meridian Analytics",
    description:
      "Product analytics dashboard for B2B SaaS — funnels, retention, and revenue reports.",
    tags: ["analytics", "dashboard"],
    gradient: "from-zinc-950 via-zinc-900 to-stone-900",
  },
  {
    name: "Loop & Co.",
    description: "Subscription management for indie makers — plans, invoicing, and churn alerts.",
    tags: ["billing", "indie"],
    gradient: "from-stone-950 via-amber-950/75 to-zinc-950",
  },
  {
    name: "Fieldnotes",
    description:
      "A public knowledge base powered by the content site — 200 keyword pages, Pagefind search.",
    tags: ["content", "seo"],
    gradient: "from-zinc-900 via-stone-900 to-black",
  },
  {
    name: "Ocratra",
    description: "AI-assisted document review — uploads to R2, credits consumed per page analyzed.",
    tags: ["ai", "credits"],
    gradient: "from-black via-zinc-900 to-amber-950/65",
  },
];

function Showcase() {
  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in mx-auto w-full max-w-6xl flex-1 px-4 py-16 sm:px-6">
        <div className="mb-10 max-w-xl">
          <h1 className="display-type rise text-3xl font-extrabold text-ink-1 sm:text-4xl">
            Built with {siteConfig.brand.name}
          </h1>
          <p className="rise stagger-1 mt-3 text-base leading-relaxed text-ink-2">
            Demo showcase — replace these cards with your projects when you ship.
          </p>
        </div>
        <div className="grid gap-6 sm:grid-cols-2">
          {SITES.map((site) => (
            <div
              key={site.name}
              className="glass-surface group overflow-hidden rounded-[24px] transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-md"
            >
              <div
                aria-hidden="true"
                className={`relative h-48 border-b border-white/10 bg-gradient-to-br ${site.gradient}`}
              >
                <div className="absolute inset-0 flex items-center justify-center">
                  <span className="display-type text-3xl font-bold tracking-tight text-white/25 sm:text-4xl">
                    {site.name}
                  </span>
                </div>
                <div className="absolute top-3.5 right-3.5 flex h-8 w-8 items-center justify-center rounded-full border border-white/15 bg-white/10 text-coral-500 opacity-0 transition-opacity duration-200 group-hover:opacity-100">
                  <ArrowUpRight className="h-4 w-4" />
                </div>
              </div>
              <div className="p-6">
                <h2 className="display-type text-lg font-bold text-ink-1">{site.name}</h2>
                <p className="mt-1.5 text-sm leading-relaxed text-ink-2">{site.description}</p>
                <div className="mt-4 flex flex-wrap items-center gap-1.5">
                  {site.tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-ink-2"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
