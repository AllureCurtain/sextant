import { createFileRoute, Link } from "@tanstack/react-router";
import { Image, Shapes, Clapperboard, ArrowRight } from "lucide-react";
import { SiteHeader } from "#/components/site-header";

export const Route = createFileRoute("/tools/")({ component: Tools });

const TOOLS = [
  {
    to: "/tools/og-image",
    icon: Image,
    name: "OG image generator",
    description:
      "Compose a 1200×630 social card from a title, subtitle, and theme — then download it as a PNG. Everything runs in your browser.",
    status: "Free",
  },
  {
    to: "/tools/logo-icon",
    icon: Shapes,
    name: "Logo icon generator",
    description:
      "Turn a company name into a simple monogram icon: pick a shape and an accent color, download SVG or PNG.",
    status: "Free",
  },
  {
    to: "/tools/video-intro",
    icon: Clapperboard,
    name: "Video intro generator",
    description:
      "Animate a 1280×720 60fps product title card with spring typography, brass accents, and export WebM video or a poster PNG locally.",
    status: "Free",
  },
] as const;

function Tools() {
  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in mx-auto w-full max-w-6xl flex-1 px-4 py-16 sm:px-6">
        <div className="mb-10 max-w-xl">
          <h1 className="display-type rise text-3xl font-extrabold text-ink-1 sm:text-4xl">
            Small tools, no sign-up
          </h1>
          <p className="rise stagger-1 mt-3 text-base leading-relaxed text-ink-2">
            Three client-side utilities compose social cards, geometric icons, and animated 720p
            product intro clips right in your browser without an account or credits.
          </p>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {TOOLS.map((tool) => (
            <Link
              key={tool.name}
              to={tool.to}
              className="glass-surface group flex flex-col justify-between rounded-[24px] p-6 transition-[transform,box-shadow] duration-200 hover:-translate-y-0.5 hover:shadow-md"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent-soft text-ink-1">
                    <tool.icon className="h-5 w-5" />
                  </div>
                  <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-[11px] font-medium text-ink-2">
                    {tool.status}
                  </span>
                </div>
                <h2 className="display-type mt-4 text-lg font-bold text-ink-1">{tool.name}</h2>
                <p className="mt-2 text-sm leading-relaxed text-ink-2">{tool.description}</p>
              </div>
              <span className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-1 transition-colors group-hover:text-coral-600 dark:group-hover:text-coral-500">
                Open{" "}
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
              </span>
            </Link>
          ))}
        </div>
      </main>
    </div>
  );
}
