import { createFileRoute, Link } from "@tanstack/react-router";
import { SiteHeader } from "#/components/site-header";
import { roadmapItems, type RoadmapStatus } from "#/data/roadmap";

export const Route = createFileRoute("/roadmap")({ component: Roadmap });
const columns: { status: RoadmapStatus; label: string }[] = [
  { status: "planned", label: "Planned" },
  { status: "in-progress", label: "In progress" },
  { status: "shipped", label: "Shipped" },
];
function Roadmap() {
  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in mx-auto w-full max-w-5xl flex-1 px-4 py-16">
        <p className="label-caps text-signal">Roadmap</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink-1">What comes next</h1>
        <p className="mt-3 max-w-2xl text-ink-2">
          This is a template example. The items below demonstrate a public roadmap; they are not
          product commitments or promised release dates.
        </p>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {columns.map(({ status, label }) => {
            const items = roadmapItems.filter((item) => item.status === status);
            return (
              <section key={status} aria-labelledby={`roadmap-${status}`}>
                <h2 id={`roadmap-${status}`} className="text-lg font-semibold text-ink-1">
                  {label}
                </h2>
                {items.length ? (
                  <ul className="mt-4 space-y-4">
                    {items.map((item) => (
                      <li
                        key={item.id}
                        className="rounded-xl border border-border bg-panel p-5 shadow-xs"
                      >
                        <span className="label-caps text-ink-3">Example</span>
                        <h3 className="mt-2 font-medium text-ink-1">{item.title}</h3>
                        <p className="mt-2 text-sm leading-relaxed text-ink-2">
                          {item.description}
                        </p>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-4 text-sm text-ink-3">No items in this stage.</p>
                )}
              </section>
            );
          })}
        </div>
        <Link to="/waitlist" className="mt-10 inline-block text-sm text-accent-700">
          Register your interest
        </Link>
      </main>
    </div>
  );
}
