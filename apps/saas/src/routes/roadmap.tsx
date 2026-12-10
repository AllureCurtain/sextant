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
      <main className="page-in mx-auto w-full max-w-6xl flex-1 px-4 py-16 sm:px-6">
        <h1 className="display-type text-3xl font-extrabold text-ink-1 sm:text-4xl">
          What comes next
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-2">
          This is a template example. The items below demonstrate a public roadmap; they are not
          product commitments or promised release dates.
        </p>
        <div className="mt-10 grid gap-6 md:grid-cols-3">
          {columns.map(({ status, label }) => {
            const items = roadmapItems.filter((item) => item.status === status);
            return (
              <section key={status} aria-labelledby={`roadmap-${status}`}>
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${
                      status === "shipped"
                        ? "bg-up"
                        : status === "in-progress"
                          ? "bg-coral-500"
                          : "bg-ink-3"
                    }`}
                  />
                  <h2
                    id={`roadmap-${status}`}
                    className="display-type text-lg font-bold text-ink-1"
                  >
                    {label}
                  </h2>
                </div>
                {items.length ? (
                  <ul className="mt-4 space-y-4">
                    {items.map((item) => (
                      <li key={item.id} className="glass-surface rounded-[22px] p-5">
                        <span className="label-caps text-coral-600 dark:text-coral-500">
                          Example
                        </span>
                        <h3 className="mt-2 font-semibold text-ink-1">{item.title}</h3>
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
        <Link
          to="/waitlist"
          className="mt-10 inline-flex h-11 items-center justify-center rounded-full border border-border-strong bg-panel px-5 text-sm font-semibold text-ink-1 shadow-xs transition-colors hover:bg-panel-2"
        >
          Register your interest
        </Link>
      </main>
    </div>
  );
}
