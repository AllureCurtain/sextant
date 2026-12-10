import { Check, Cloud, FileText, Layers, ShieldCheck } from "lucide-react";
import { useState, type PointerEvent } from "react";

type FocusWorker = "content" | "saas";

const CONTENT_ITEMS = [
  "Guides, topic hubs & RSS feeds",
  "sitemap.xml, robots.txt & llms.txt",
  "Build-time Pagefind index (zero server cost)",
  "Zero auth or billing code imported",
];

const SAAS_ITEMS = [
  "Better Auth (credentials, Google & GitHub)",
  "Stripe subscriptions, portal & integer ledger",
  "R2 private file quotas & avatar uploads",
  "Durable Queues, Cron & Workers AI tasks",
];

function trackSpotlight(e: PointerEvent<HTMLButtonElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * 100;
  const y = ((e.clientY - rect.top) / rect.height) * 100;
  e.currentTarget.style.setProperty("--mx", `${x.toFixed(1)}%`);
  e.currentTarget.style.setProperty("--my", `${y.toFixed(1)}%`);
}

export function DualWorkerFlow() {
  const [focus, setFocus] = useState<FocusWorker>("saas");
  const [pulseKey, setPulseKey] = useState(0);

  function selectWorker(worker: FocusWorker) {
    setFocus(worker);
    setPulseKey((k) => k + 1);
  }

  return (
    <section className="scroll-float py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="display-type text-3xl font-bold text-ink-1 sm:text-4xl">
            Two Workers,{" "}
            <span className="font-editorial text-coral-600 dark:text-coral-500">
              one clean boundary
            </span>
          </h2>
          <p className="mt-3 text-base leading-relaxed text-ink-2">
            Publish guides and SEO updates without risking your auth or billing Worker. Both apps
            share public site configuration while keeping runtimes and databases strictly separate.
          </p>
        </div>

        <div className="mt-10 grid items-center gap-6 lg:grid-cols-[1fr_220px_1fr] lg:gap-0">
          {/* Left hub: Astro Content Worker */}
          <button
            type="button"
            onClick={() => selectWorker("content")}
            onPointerMove={trackSpotlight}
            className={`glass-surface spotlight-card cursor-pointer rounded-[26px] p-6 text-left transition-[transform,border-color,box-shadow,opacity] duration-300 hover:-translate-y-1 ${
              focus === "content"
                ? "ring-2 ring-coral-500/45 shadow-md"
                : "opacity-88 hover:opacity-100"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-coral-100 text-coral-600 dark:text-coral-500">
                  <FileText className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-lg font-semibold text-ink-1">Content Worker</h3>
                  <p className="font-mono text-xs text-ink-3">apps/content · Astro</p>
                </div>
              </div>
              <span className="rounded-full border border-border bg-panel-2 px-3 py-1 text-xs font-medium text-ink-2">
                Static edge
              </span>
            </div>

            <ul className="mt-5 space-y-2.5 text-sm text-ink-2">
              {CONTENT_ITEMS.map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <Check className="h-4 w-4 shrink-0 text-coral-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </button>

          {/* Dual-layer curved Bezier SVG conduit + gliding photon orbs + Edge ripple */}
          <div className="relative flex flex-col items-center justify-center px-3 py-2">
            <div className="relative flex w-full items-center justify-center">
              <svg
                viewBox="0 0 180 112"
                className="hidden h-28 w-full overflow-visible lg:block"
                aria-hidden="true"
              >
                <defs>
                  <path
                    id="conduit-top"
                    d="M -12 34 C 42 34, 52 56, 90 56 C 128 56, 138 34, 192 34"
                  />
                  <path
                    id="conduit-bottom"
                    d="M 192 78 C 138 78, 128 56, 90 56 C 52 56, 42 78, -12 78"
                  />
                </defs>

                {/* Base tracks */}
                <use
                  href="#conduit-top"
                  fill="none"
                  className="stroke-border-strong"
                  strokeWidth="1.5"
                />
                <use
                  href="#conduit-bottom"
                  fill="none"
                  className="stroke-border-strong"
                  strokeWidth="1.5"
                />

                {/* Soft glowing halo */}
                <use
                  href="#conduit-top"
                  fill="none"
                  className={`stroke-ink-1/35 transition-opacity duration-300 dark:stroke-white/35 ${
                    focus === "saas" ? "opacity-25" : "opacity-10"
                  }`}
                  strokeWidth="6"
                />
                <use
                  href="#conduit-bottom"
                  fill="none"
                  className={`stroke-coral-500 transition-opacity duration-300 ${
                    focus === "content" ? "opacity-25" : "opacity-10"
                  }`}
                  strokeWidth="6"
                />

                {/* Animated beam dashes */}
                <use
                  href="#conduit-top"
                  fill="none"
                  className="beam-flow stroke-ink-1 dark:stroke-white/90"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />
                <use
                  href="#conduit-bottom"
                  fill="none"
                  className="beam-flow stroke-coral-500"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                />

                {/* Traveling photon orbs */}
                <circle r="3" className="fill-ink-1 dark:fill-white">
                  <animateMotion dur="3.4s" repeatCount="indefinite">
                    <mpath href="#conduit-top" />
                  </animateMotion>
                </circle>
                <circle r="3" className="fill-coral-500">
                  <animateMotion dur="4.1s" repeatCount="indefinite">
                    <mpath href="#conduit-bottom" />
                  </animateMotion>
                </circle>
              </svg>

              <div className="relative flex items-center justify-center lg:absolute">
                <span
                  key={pulseKey}
                  aria-hidden="true"
                  className="edge-ripple pointer-events-none absolute inset-0 rounded-full border border-ink-1/40 dark:border-white/45"
                />
                <div className="glass-pill relative z-10 flex h-20 w-20 flex-col items-center justify-center rounded-full text-center">
                  <Cloud className="h-5 w-5 text-ink-1 dark:text-white" />
                  <span className="mt-1 text-[11px] font-semibold text-ink-1">Edge</span>
                </div>
              </div>
            </div>

            <div
              key={focus}
              className="code-swap mt-2.5 rounded-full border border-border bg-panel/75 px-3 py-1 text-center font-mono text-[10px] leading-tight text-ink-2"
            >
              {focus === "content" ? "guides -> Static CDN" : "app -> Workers + D1/PG"}
            </div>
          </div>

          {/* Right hub: TanStack Start + Hono SaaS Worker */}
          <button
            type="button"
            onClick={() => selectWorker("saas")}
            onPointerMove={trackSpotlight}
            className={`glass-surface spotlight-card cursor-pointer rounded-[26px] p-6 text-left transition-[transform,border-color,box-shadow,opacity] duration-300 hover:-translate-y-1 ${
              focus === "saas"
                ? "ring-2 ring-ink-1/30 shadow-md dark:ring-white/35"
                : "opacity-88 hover:opacity-100"
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent-soft text-accent-600 dark:text-accent-500">
                  <Layers className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-lg font-semibold text-ink-1">SaaS Worker</h3>
                  <p className="font-mono text-xs text-ink-3">apps/saas · TanStack + Hono</p>
                </div>
              </div>
              <span className="rounded-full border border-border bg-panel-2 px-3 py-1 text-xs font-medium text-ink-2">
                App + API
              </span>
            </div>

            <ul className="mt-5 space-y-2.5 text-sm text-ink-2">
              {SAAS_ITEMS.map((item) => (
                <li key={item} className="flex items-center gap-2.5">
                  <ShieldCheck className="h-4 w-4 shrink-0 text-accent-600 dark:text-accent-500" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </button>
        </div>
      </div>
    </section>
  );
}
