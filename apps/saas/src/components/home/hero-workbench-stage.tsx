import { siteConfig } from "@sextant/site-config";
import {
  Check,
  Cpu,
  FileCheck2,
  Globe,
  Play,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import { useEffect, useRef, useState, type PointerEvent } from "react";

type PresetKey = "subscription-saas" | "ai-credit" | "free-tool" | "agent-ops";
type OgSwatchKey = "Alabaster" | "Obsidian" | "Amber";
type AgentTransportKey = "mcp" | "cli";

const PRESETS: { key: PresetKey; label: string }[] = [
  { key: "subscription-saas", label: "Subscriptions" },
  { key: "ai-credit", label: "AI Credits" },
  { key: "free-tool", label: "Free Tool" },
  { key: "agent-ops", label: "Agent Ops" },
];

const PRESET_URLS: Record<PresetKey, string> = {
  "subscription-saas": "sextant.785777.xyz/dashboard",
  "ai-credit": "sextant.785777.xyz/playground",
  "free-tool": "sextant.785777.xyz/tools/og-image",
  "agent-ops": "sextant.785777.xyz/admin/security/approvals",
};

const OG_SWATCHES: Record<
  OgSwatchKey,
  { surface: string; pill: string; title: string; subtitle: string; badge: string }
> = {
  Alabaster: {
    surface:
      "bg-gradient-to-br from-zinc-100 via-white to-stone-100 border-zinc-300/80 dark:from-zinc-900 dark:via-zinc-900/95 dark:to-zinc-800/80 dark:border-white/12",
    pill: "bg-zinc-900/8 text-ink-1 dark:bg-white/10 dark:text-zinc-200",
    title: "Ship faster on Cloudflare Workers",
    subtitle: "TanStack Start + Astro SEO Hub",
    badge: "MIT · Open Source",
  },
  Obsidian: {
    surface: "bg-gradient-to-br from-black via-zinc-950 to-zinc-900 border-white/15",
    pill: "bg-white/10 text-coral-500",
    title: "Ship faster on Cloudflare Workers",
    subtitle: "TanStack Start + Astro SEO Hub",
    badge: "D1 or PostgreSQL",
  },
  Amber: {
    surface:
      "bg-gradient-to-br from-amber-500/18 via-orange-500/8 to-yellow-500/12 border-amber-500/30",
    pill: "bg-amber-500/15 text-amber-800 dark:text-coral-500",
    title: "Ship faster on Cloudflare Workers",
    subtitle: "TanStack Start + Astro SEO Hub",
    badge: "Zero Lock-In",
  },
};

export function HeroWorkbenchStage() {
  const [preset, setPreset] = useState<PresetKey>("subscription-saas");
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const activeIndex = PRESETS.findIndex((p) => p.key === preset);

  function handlePointerMove(e: PointerEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    e.currentTarget.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
    e.currentTarget.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);

    if (
      typeof window !== "undefined" &&
      window.matchMedia("(pointer: fine) and (prefers-reduced-motion: no-preference)").matches
    ) {
      const ry = (px - 0.5) * 4.4;
      const rx = (0.5 - py) * 3.6;
      setTilt({ rx, ry });
    }
  }

  function handlePointerLeave() {
    setTilt({ rx: 0, ry: 0 });
  }

  return (
    <div className="rise stagger-4 relative mx-auto mt-10 max-w-5xl">
      <div
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={{
          transform: `perspective(1400px) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg)`,
        }}
        className="glass-surface spotlight-card overflow-hidden rounded-[28px] p-2.5 transition-transform duration-500 ease-[var(--ease-spring)] sm:p-3.5"
      >
        {/* Top chrome bar with preset switcher */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-[20px] border border-border bg-panel/70 px-4 py-2.5 backdrop-blur-md">
          <div className="flex items-center gap-3">
            <div className="flex items-center gap-1.5" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-neutral-300 dark:bg-neutral-600" />
              <span className="h-2.5 w-2.5 rounded-full bg-neutral-300 dark:bg-neutral-600" />
              <span className="h-2.5 w-2.5 rounded-full bg-neutral-300 dark:bg-neutral-600" />
            </div>
            <span className="hidden rounded-full border border-border bg-panel-2/80 px-3 py-1 font-mono text-[11px] text-ink-3 sm:inline-block">
              {PRESET_URLS[preset]}
            </span>
          </div>

          {/* Sliding segmented preset switcher */}
          <div
            role="tablist"
            aria-label="Starter preset preview"
            className="relative grid w-full grid-cols-4 rounded-full border border-border bg-panel-2/90 p-1 sm:w-auto sm:min-w-[420px]"
          >
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-0.5rem)/4)] rounded-full bg-panel shadow-sm ring-1 ring-border transition-transform duration-300 ease-[var(--ease-spring)]"
              style={{ transform: `translateX(${activeIndex * 100}%)` }}
            />
            {PRESETS.map((item) => {
              const selected = item.key === preset;
              return (
                <button
                  key={item.key}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => setPreset(item.key)}
                  className={`relative z-10 cursor-pointer rounded-full px-1 py-1.5 text-center text-[10.5px] font-medium whitespace-nowrap transition-colors duration-200 sm:px-3 sm:text-xs ${
                    selected ? "text-ink-1" : "text-ink-3 hover:text-ink-2"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Dynamic interactive stage */}
        <div className="mt-2.5 overflow-hidden rounded-[20px] border border-border bg-panel/85 text-left">
          {preset === "subscription-saas" && <SubscriptionStage />}
          {preset === "ai-credit" && <AiCreditStage />}
          {preset === "free-tool" && <FreeToolStage />}
          {preset === "agent-ops" && <AgentOpsStage />}
        </div>
      </div>

      <p className="mt-3 text-center text-[13px] text-ink-3">
        Interactive preview with illustrative data. Switch presets above to inspect each mode.
      </p>
    </div>
  );
}

function SubscriptionStage() {
  const ledgerRows = [
    { event: "invoice.paid · Pro monthly", delta: "+1,000 cr", time: "Just now", positive: true },
    { event: "ai.summarize · Llama 3.2", delta: "-1 cr", time: "4m ago", positive: false },
    { event: "r2.upload · release-notes.pdf", delta: "0 cr", time: "18m ago", positive: false },
  ];

  return (
    <div className="code-swap grid lg:grid-cols-[200px_1fr]">
      {/* Sculpted ink/frosted sidebar rail */}
      <aside className="hidden flex-col justify-between border-r border-border bg-zinc-950 p-4 text-zinc-100 lg:flex dark:bg-black/80">
        <div>
          <div className="flex items-center justify-between px-2 pb-4">
            <span className="text-sm font-semibold tracking-tight text-white">
              {siteConfig.brand.name}
            </span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-coral-500">
              Pro
            </span>
          </div>
          <div className="space-y-1 text-xs">
            {["Dashboard", "Playground", "Files", "Settings"].map((label, i) => (
              <div
                key={label}
                className={`flex items-center justify-between rounded-xl px-3 py-2 ${
                  i === 0 ? "bg-white/12 font-medium text-white" : "text-white/60"
                }`}
              >
                <span>{label}</span>
                {i === 0 && <span className="h-1.5 w-1.5 rounded-full bg-coral-500" />}
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-[11px] text-white/75">
          <p className="font-medium text-white">D1 / Hyperdrive</p>
          <p className="mt-0.5 text-white/55">Better Auth active</p>
        </div>
      </aside>

      {/* Main workspace view */}
      <div className="p-5 sm:p-6">
        <div className="grid gap-3.5 sm:grid-cols-3">
          <div className="rounded-[16px] border border-border bg-panel-2/60 p-4">
            <p className="text-[13px] font-medium text-ink-3">Available credits</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight text-ink-1 tabular-nums sm:text-3xl">
              1,240
            </p>
            <p className="mt-1 text-xs text-up">Integer minor-unit ledger</p>
          </div>
          <div className="rounded-[16px] border border-border bg-panel-2/60 p-4">
            <p className="text-[13px] font-medium text-ink-3">Subscription</p>
            <p className="mt-1.5 text-2xl font-bold tracking-tight text-ink-1 sm:text-3xl">Pro</p>
            <p className="mt-1 text-xs text-ink-3">Stripe webhook synced</p>
          </div>
          <div className="rounded-[16px] border border-border bg-panel-2/60 p-4">
            <p className="text-[13px] font-medium text-ink-3">Edge activity</p>
            {/* Animated SVG Bezier sparkline + pulsing live endpoint halo */}
            <svg
              viewBox="0 0 180 48"
              className="mt-2 h-11 w-full overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="stage-area" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="currentColor" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              </defs>
              <g className="text-coral-500">
                <path
                  d="M 4 38 C 28 36, 36 22, 58 24 C 82 26, 94 12, 118 15 C 140 18, 154 7, 174 8 L 174 46 L 4 46 Z"
                  fill="url(#stage-area)"
                />
                <path
                  d="M 4 38 C 28 36, 36 22, 58 24 C 82 26, 94 12, 118 15 C 140 18, 154 7, 174 8"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  className="sparkline-draw"
                />
                <circle cx="174" cy="8" r="7" fill="currentColor" className="halo-pulse" />
                <circle cx="174" cy="8" r="3.5" fill="currentColor" />
              </g>
            </svg>
          </div>
        </div>

        <div className="mt-4 overflow-hidden rounded-[16px] border border-border bg-panel/70">
          <div className="flex items-center justify-between border-b border-border bg-panel-2/50 px-4 py-2.5 text-xs font-medium text-ink-3">
            <span>Recent credit ledger</span>
            <span>Atomic settlement</span>
          </div>
          <div className="divide-y divide-border">
            {ledgerRows.map((row, idx) => (
              <div
                key={row.event}
                style={{ animationDelay: `${idx * 75}ms` }}
                className="row-pop-in flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-sm"
              >
                <div className="flex items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className={`h-2 w-2 rounded-full ${row.positive ? "bg-up" : "bg-accent-600 dark:bg-accent-500"}`}
                  />
                  <span className="font-medium text-ink-1">{row.event}</span>
                </div>
                <div className="flex items-center gap-4 text-xs">
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      row.positive ? "text-up" : "text-ink-2"
                    }`}
                  >
                    {row.delta}
                  </span>
                  <span className="text-ink-3">{row.time}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

const AI_RESULTS = [
  "Each Worker deploys independently. Astro serves static HTML, RSS, sitemaps, and llms.txt at the edge, while TanStack Start + Hono handles authenticated sessions, Stripe orders, and queued AI tasks.",
  "Credit reservations lock atomically before model inference runs. Failed or timed-out tasks refund cleanly through the ledger without manual support intervention.",
];

function AiCreditStage() {
  const [running, setRunning] = useState(false);
  const [runCount, setRunCount] = useState(1);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  function triggerSampleTask() {
    if (running) return;
    setRunning(true);
    timerRef.current = setTimeout(() => {
      setRunning(false);
      setRunCount((c) => c + 1);
    }, 650);
  }

  return (
    <div className="code-swap grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
      <div className="flex flex-col justify-between rounded-[16px] border border-border bg-panel-2/55 p-4">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink-1">
              <Cpu className="h-4 w-4 text-accent-600 dark:text-accent-500" />
              Workers AI Playground
            </span>
            <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent-700 dark:text-accent-500">
              {running ? "1 credit reserved" : `Settled (-${runCount} cr)`}
            </span>
          </div>
          <div className="mt-3 rounded-[14px] border border-border bg-panel/80 p-3.5 text-sm leading-relaxed text-ink-2">
            Summarize deployment topology for an independent Astro content site and TanStack Start
            SaaS Worker sharing Cloudflare R2 and Queues.
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-ink-3">
            {["Llama 3.2", "Aura 2 TTS", "Flux Schnell"].map((model, idx) => (
              <span
                key={model}
                className={`rounded-full border px-2.5 py-1 ${
                  idx === 0
                    ? "border-accent-600/30 bg-accent-soft font-medium text-accent-700 dark:text-accent-500"
                    : "border-border bg-panel text-ink-3"
                }`}
              >
                {model}
              </span>
            ))}
          </div>

          <button
            type="button"
            onClick={triggerSampleTask}
            disabled={running}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-ink-1 px-3.5 py-1.5 text-xs font-semibold text-page transition-[transform,opacity] duration-150 hover:opacity-90 active:scale-95 disabled:opacity-60"
          >
            <Play className="h-3 w-3" />
            {running ? "Running…" : "Run sample task"}
          </button>
        </div>
      </div>

      <div className="flex flex-col justify-between rounded-[16px] border border-border bg-panel-2/55 p-4">
        <div>
          <div className="flex items-center justify-between text-xs text-ink-3">
            <span className="inline-flex items-center gap-1.5 font-medium text-up">
              <Check className="h-3.5 w-3.5" />
              {running ? "Streaming queued output…" : "Task settled atomically"}
            </span>
            <span className="font-mono tabular-nums">Run #{runCount}</span>
          </div>

          {running && (
            <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-panel">
              <div className="shimmer h-full w-1/2 rounded-full bg-gradient-to-r from-ink-1 via-coral-500 to-ink-1 dark:from-white dark:via-coral-500 dark:to-white" />
            </div>
          )}

          <p key={runCount} className="code-swap mt-3 text-sm leading-relaxed text-ink-1">
            {AI_RESULTS[(runCount - 1) % AI_RESULTS.length]}
          </p>
        </div>
        <div className="mt-4 flex items-center justify-between rounded-xl border border-border bg-panel px-3.5 py-2 text-xs text-ink-3">
          <span>Persisted to D1 / PostgreSQL</span>
          <span className="font-medium text-ink-2">Refunded on failure</span>
        </div>
      </div>
    </div>
  );
}

function FreeToolStage() {
  const [swatch, setSwatch] = useState<OgSwatchKey>("Alabaster");
  const activeSwatch = OG_SWATCHES[swatch];
  const isDarkCard = swatch === "Obsidian";

  return (
    <div className="code-swap grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
      <div className="flex flex-col justify-between rounded-[16px] border border-border bg-panel-2/55 p-4">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-2 text-sm font-semibold text-ink-1">
              <Sparkles className="h-4 w-4 text-coral-500" />
              Live OG Image Studio
            </span>
            <div className="flex items-center gap-1.5" role="group" aria-label="OG theme swatch">
              {(Object.keys(OG_SWATCHES) as OgSwatchKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setSwatch(key)}
                  className={`cursor-pointer rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                    swatch === key
                      ? "border-accent-600/40 bg-panel text-ink-1 shadow-xs"
                      : "border-border bg-panel-2 text-ink-3 hover:text-ink-2"
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive mini OG card preview */}
          <div
            key={swatch}
            className={`code-swap mt-3.5 rounded-[14px] border p-4 transition-colors duration-300 ${activeSwatch.surface}`}
          >
            <span
              className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${activeSwatch.pill}`}
            >
              {activeSwatch.badge}
            </span>
            <p
              className={`mt-2.5 text-base font-bold tracking-tight ${
                isDarkCard ? "text-white" : "text-ink-1"
              }`}
            >
              {activeSwatch.title}
            </p>
            <p className={`mt-1 text-xs ${isDarkCard ? "text-zinc-400" : "text-ink-2"}`}>
              {activeSwatch.subtitle}
            </p>
          </div>
        </div>

        <div className="mt-3 flex items-center justify-between text-xs text-ink-3">
          <span>/tools/og-image · Zero server state</span>
          <span className="font-medium text-ink-2">Export PNG</span>
        </div>
      </div>

      <div className="flex flex-col justify-between rounded-[16px] border border-border bg-panel-2/55 p-4">
        <div className="flex items-center justify-between">
          <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink-1">
            <Globe className="h-4 w-4 text-accent-600 dark:text-accent-500" />
            Paired Astro SEO / GEO Site
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-panel px-2.5 py-0.5 text-xs font-medium text-up">
            <FileCheck2 className="h-3.5 w-3.5" />
            Static build
          </span>
        </div>
        <div className="mt-3 space-y-2 text-xs">
          {[
            "sitemap.xml + robots.txt + llms-full.txt",
            "Pagefind client-side guide search",
            "301 redirect rules on slug rename",
          ].map((item) => (
            <div
              key={item}
              className="flex items-center gap-2 rounded-xl border border-border bg-panel px-3 py-2 text-ink-2"
            >
              <Check className="h-3.5 w-3.5 shrink-0 text-up" />
              <span>{item}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

const AGENT_SNIPPETS: Record<AgentTransportKey, string> = {
  mcp: [
    "POST /api/admin/mcp",
    "Authorization: Bearer sk_admin_*",
    "tool: admin_credits_adjust",
    'args: { user: "usr_01", delta: +500 }',
    "",
    "<- 202 pending_approval",
  ].join("\n"),
  cli: [
    "$ pnpm admin credits adjust \\",
    "    --user usr_01 --delta 500 \\",
    '    --reason "Launch credit"',
    "",
    "-> exit 4 (pending_approval)",
  ].join("\n"),
};

function AgentOpsStage() {
  const [transport, setTransport] = useState<AgentTransportKey>("mcp");
  const [approved, setApproved] = useState(false);

  return (
    <div className="code-swap grid gap-5 p-5 sm:grid-cols-2 sm:p-6">
      {/* Left card: Agent Proposal (MCP / CLI toggle) */}
      <div className="flex flex-col justify-between rounded-[16px] border border-border bg-panel-2/55 p-4">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink-1">
              <Terminal className="h-4 w-4 text-coral-500" />
              Agent Control Plane
            </span>
            <div className="flex items-center gap-1" role="group" aria-label="Agent transport">
              {(
                [
                  { key: "mcp", label: "MCP" },
                  { key: "cli", label: "CLI" },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.key}
                  type="button"
                  aria-pressed={transport === mode.key}
                  onClick={() => setTransport(mode.key)}
                  className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                    transport === mode.key
                      ? "border-accent-600/40 bg-panel text-ink-1 shadow-xs"
                      : "border-border bg-panel-2 text-ink-3 hover:text-ink-2"
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>
          </div>

          <div
            key={transport}
            className="code-swap mt-3 overflow-x-auto rounded-[14px] border border-white/10 bg-[#0c0c0e] p-3.5 font-mono text-xs leading-relaxed text-zinc-200"
          >
            <pre className="m-0 whitespace-pre">{AGENT_SNIPPETS[transport]}</pre>
          </div>
        </div>

        <p className="mt-3 text-xs text-ink-3">
          Scoped sk_admin_* · Idempotency-Key verified · HUMAN_ONLY red lines enforced
        </p>
      </div>

      {/* Right card: Governed L3 Approval & Audit Diff */}
      <div className="flex flex-col justify-between rounded-[16px] border border-border bg-panel-2/55 p-4">
        <div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-sm font-semibold text-ink-1">
              <ShieldCheck className="h-4 w-4 text-accent-600 dark:text-accent-500" />
              credits.adjust · L3
            </span>
            <span
              className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${
                approved
                  ? "border border-border bg-panel text-up"
                  : "bg-accent-soft text-accent-700 dark:text-accent-500"
              }`}
            >
              {approved ? "Executed · Audited" : "Pending L3 Approval"}
            </span>
          </div>

          <div className="mt-3 flex items-center justify-between rounded-xl border border-border bg-panel px-3.5 py-2 text-xs">
            <span className="font-mono text-ink-2">target: usr_01</span>
            <span className="font-mono font-semibold text-up tabular-nums">+500 cr</span>
          </div>

          {approved ? (
            <div className="code-swap mt-3 overflow-x-auto rounded-[14px] border border-white/10 bg-[#0c0c0e] p-3.5 font-mono text-xs leading-relaxed text-zinc-200">
              <p className="text-[11px] text-zinc-400">admin_audit_log · diff</p>
              <p className="mt-1">
                credits: <span className="text-zinc-400">1,240</span> -&gt;{" "}
                <span className="font-semibold text-up">1,740</span>
              </p>
              <p>reviewer: human_session</p>
              <p>secretsRedacted: true</p>
            </div>
          ) : (
            <div className="mt-3 rounded-[14px] border border-border bg-panel/80 p-3.5 text-xs leading-relaxed text-ink-2">
              Queued by agent · Awaiting human browser session + Origin check
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center justify-end">
          {approved ? (
            <button
              type="button"
              onClick={() => setApproved(false)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-panel px-3.5 py-1.5 text-xs font-semibold text-ink-1 transition-colors duration-150 hover:bg-panel-2"
            >
              <RotateCcw className="h-3 w-3" />
              Reset preview
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setApproved(true)}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-ink-1 px-3.5 py-1.5 text-xs font-semibold text-page transition-[transform,opacity] duration-150 hover:opacity-90 active:scale-95"
            >
              <Check className="h-3 w-3" />
              Approve &amp; execute
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
