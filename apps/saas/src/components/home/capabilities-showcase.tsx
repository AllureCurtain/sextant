import {
  Check,
  Cpu,
  Database,
  FolderLock,
  Minus,
  Plus,
  RotateCcw,
  ShieldCheck,
  Upload,
} from "lucide-react";
import { useState, type PointerEvent } from "react";

type DbEngine = "d1" | "postgres";
type AiMode = "Summarize" | "Translate" | "Speech" | "Image";

const AI_MODE_LIST: AiMode[] = ["Summarize", "Translate", "Speech", "Image"];

const DB_EXAMPLES: Record<
  DbEngine,
  {
    subtitle: string;
    migration: string;
    code: string;
  }
> = {
  d1: {
    subtitle: "Zero-ops edge SQLite with atomic Drizzle batches and ledger triggers.",
    migration: "pnpm --filter @sextant/saas db:migrate:local",
    code: `const store = getStore(); // DATABASE_PROVIDER=d1
const entitlement = await store.credits.consume({
  userId: session.user.id,
  amount: 1,
  action: "ai.summarize",
});`,
  },
  postgres: {
    subtitle: "Hosted PostgreSQL via Hyperdrive with row locks and advisory transactions.",
    migration: "pnpm --filter @sextant/saas db:migrate:postgres",
    code: `const store = getStore(); // DATABASE_PROVIDER=postgres
const entitlement = await store.credits.consume({
  userId: session.user.id,
  amount: 1,
  action: "ai.summarize",
});`,
  },
};

const AI_MODES: Record<AiMode, { model: string; preview: string }> = {
  Summarize: {
    model: "@cf/meta/llama-3.2-3b-instruct",
    preview: "Condenses long technical notes into concise action bullets and persists the result.",
  },
  Translate: {
    model: "@cf/meta/m2m100-1.2b",
    preview: "Translates across ten configured language pairs with auto-detect and pair labels.",
  },
  Speech: {
    model: "@cf/deepgram/aura-2-en",
    preview: "Synthesizes bounded MP3 audio stored privately in R2 for authenticated playback.",
  },
  Image: {
    model: "@cf/black-forest-labs/flux-1-schnell",
    preview: "Generates images via durable queued inference with automatic credit refund on error.",
  },
};

interface DemoLedgerRow {
  id: string;
  label: string;
  delta: number;
}

interface DemoFileRow {
  id: string;
  name: string;
  sizeLabel: string;
  gb: number;
}

const INITIAL_FILES: DemoFileRow[] = [
  { id: "f1", name: "avatar.webp", sizeLabel: "148 KB", gb: 0.01 },
  { id: "f2", name: "q4-summary.pdf", sizeLabel: "1.41 GB", gb: 1.41 },
];

function handleSpotlight(e: PointerEvent<HTMLDivElement>) {
  const rect = e.currentTarget.getBoundingClientRect();
  const x = ((e.clientX - rect.left) / rect.width) * 100;
  const y = ((e.clientY - rect.top) / rect.height) * 100;
  e.currentTarget.style.setProperty("--mx", `${x.toFixed(1)}%`);
  e.currentTarget.style.setProperty("--my", `${y.toFixed(1)}%`);
}

export function CapabilitiesShowcase() {
  const [db, setDb] = useState<DbEngine>("d1");
  const [aiMode, setAiMode] = useState<AiMode>("Summarize");
  const [credits, setCredits] = useState(1240);
  const [floatingDelta, setFloatingDelta] = useState<{ key: number; delta: number } | null>(null);
  const [ledger, setLedger] = useState<DemoLedgerRow[]>([
    { id: "evt_01", label: "checkout.session.completed", delta: 1000 },
    { id: "evt_02", label: "ai.summarize", delta: -1 },
  ]);

  const [files, setFiles] = useState<DemoFileRow[]>(INITIAL_FILES);

  function addDemoEvent(label: string, delta: number) {
    const key = Date.now() + Math.random();
    setCredits((prev) => Math.max(0, prev + delta));
    setFloatingDelta({ key, delta });
    setLedger((prev) => [{ id: String(key), label, delta }, ...prev.slice(0, 2)]);
  }

  function addSampleFile() {
    const used = files.reduce((sum, f) => sum + f.gb, 0);
    if (used >= 4.6) return;
    const count = files.length - INITIAL_FILES.length + 1;
    setFiles((prev) => [
      {
        id: `sample-${Date.now()}`,
        name: `preview-deck-${count}.png`,
        sizeLabel: "420 MB",
        gb: 0.42,
      },
      ...prev.slice(0, 2),
    ]);
  }

  function resetFiles() {
    setFiles(INITIAL_FILES);
  }

  const dbSpec = DB_EXAMPLES[db];
  const aiSpec = AI_MODES[aiMode];
  const aiIndex = AI_MODE_LIST.indexOf(aiMode);

  const usedGb = Math.min(
    5,
    files.reduce((sum, f) => sum + f.gb, 0),
  );
  const quotaPct = (usedGb / 5) * 100;
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const strokeOffset = circumference * (1 - quotaPct / 100);

  return (
    <section className="scroll-float py-20 sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="max-w-2xl">
          <h2 className="display-type text-3xl font-bold text-ink-1 sm:text-4xl">
            Everything wired,{" "}
            <span className="font-editorial text-coral-600 dark:text-coral-500">
              ready to inspect
            </span>
          </h2>
          <p className="mt-3 text-base leading-relaxed text-ink-2">
            Switch databases, simulate an integer credit grant or debit, upload a sample R2 object,
            and inspect the primitives included in every Sextant workspace.
          </p>
        </div>

        <div className="mt-10 grid gap-5 lg:grid-cols-12">
          {/* Card 1: Interactive Database Adapter Switcher (7 cols) */}
          <div
            onPointerMove={handleSpotlight}
            className="glass-surface spotlight-card flex flex-col justify-between rounded-[26px] p-6 lg:col-span-7"
          >
            <div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent-soft text-accent-600 dark:text-accent-500">
                    <Database className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold text-ink-1">Typed AppStore Contract</h3>
                    <p className="text-xs text-ink-3">One business API over D1 or PostgreSQL</p>
                  </div>
                </div>

                {/* Sliding D1 <-> Postgres toggle */}
                <div
                  role="tablist"
                  aria-label="Database backend switcher"
                  className="relative grid grid-cols-2 rounded-full border border-border bg-panel-2 p-1"
                >
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-0.5rem)/2)] rounded-full bg-panel shadow-xs ring-1 ring-border transition-transform duration-300 ease-[var(--ease-spring)]"
                    style={{ transform: `translateX(${db === "d1" ? 0 : 100}%)` }}
                  />
                  <button
                    type="button"
                    role="tab"
                    aria-selected={db === "d1"}
                    onClick={() => setDb("d1")}
                    className={`relative z-10 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      db === "d1" ? "text-ink-1" : "text-ink-3 hover:text-ink-2"
                    }`}
                  >
                    D1 (SQLite)
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={db === "postgres"}
                    onClick={() => setDb("postgres")}
                    className={`relative z-10 cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                      db === "postgres" ? "text-ink-1" : "text-ink-3 hover:text-ink-2"
                    }`}
                  >
                    PostgreSQL
                  </button>
                </div>
              </div>

              <p key={`sub-${db}`} className="code-swap mt-4 text-sm text-ink-2">
                {dbSpec.subtitle}
              </p>
            </div>

            <div
              key={`code-${db}`}
              className="code-swap mt-5 overflow-hidden rounded-[18px] border border-border bg-zinc-950 p-4 text-zinc-100 dark:bg-black/80"
            >
              <pre className="overflow-x-auto font-mono text-xs leading-relaxed text-zinc-200">
                <code>{dbSpec.code}</code>
              </pre>
              <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2.5 font-mono text-[11px] text-white/65">
                <span>{dbSpec.migration}</span>
                <span className="text-emerald-400">Schema parity verified</span>
              </div>
            </div>
          </div>

          {/* Card 2: Interactive Stripe + Integer Credit Ledger (5 cols) */}
          <div
            onPointerMove={handleSpotlight}
            className="glass-surface spotlight-card flex flex-col justify-between rounded-[26px] p-6 lg:col-span-5"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-emerald-500/12 text-up">
                    <ShieldCheck className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold text-ink-1">Stripe &amp; Credit Ledger</h3>
                    <p className="text-xs text-ink-3">Signature-verified, integer minor units</p>
                  </div>
                </div>

                <div className="relative">
                  {floatingDelta && (
                    <span
                      key={floatingDelta.key}
                      aria-hidden="true"
                      className={`delta-float pointer-events-none absolute -top-5 right-0 font-mono text-xs font-bold tabular-nums ${
                        floatingDelta.delta > 0 ? "text-up" : "text-coral-500"
                      }`}
                    >
                      {floatingDelta.delta > 0
                        ? `+${floatingDelta.delta.toLocaleString("en-US")}`
                        : floatingDelta.delta}
                    </span>
                  )}
                  <span className="font-mono text-xl font-bold text-ink-1 tabular-nums">
                    {credits.toLocaleString("en-US")} cr
                  </span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => addDemoEvent("invoice.paid", 1000)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-panel px-3.5 py-1.5 text-xs font-medium text-ink-1 shadow-xs transition-transform duration-150 hover:-translate-y-px active:scale-95"
                >
                  <Plus className="h-3.5 w-3.5 text-up" />
                  +1,000 cr invoice
                </button>
                <button
                  type="button"
                  onClick={() => addDemoEvent("ai.summarize", -1)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-panel px-3.5 py-1.5 text-xs font-medium text-ink-1 shadow-xs transition-transform duration-150 hover:-translate-y-px active:scale-95"
                >
                  <Minus className="h-3.5 w-3.5 text-coral-500" />
                  -1 cr run
                </button>
              </div>
            </div>

            <div className="mt-5 divide-y divide-border overflow-hidden rounded-[18px] border border-border bg-panel/70">
              {ledger.map((row) => (
                <div
                  key={row.id}
                  className="row-pop-in flex items-center justify-between px-4 py-2.5 text-xs"
                >
                  <span className="font-mono text-ink-2">{row.label}</span>
                  <span
                    className={`font-mono font-semibold tabular-nums ${
                      row.delta > 0 ? "text-up" : "text-ink-1"
                    }`}
                  >
                    {row.delta > 0 ? `+${row.delta.toLocaleString("en-US")}` : row.delta} cr
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Card 3: Interactive R2 Private Files + Curved Radial Quota Ring (5 cols) */}
          <div
            onPointerMove={handleSpotlight}
            className="glass-surface spotlight-card flex flex-col justify-between rounded-[26px] p-6 lg:col-span-5"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-coral-100 text-coral-600 dark:text-coral-500">
                    <FolderLock className="h-5 w-5" />
                  </span>
                  <div>
                    <h3 className="text-lg font-semibold text-ink-1">R2 Private Storage</h3>
                    <p className="text-xs text-ink-3">Reserved per-plan quotas</p>
                  </div>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-ink-2">
                  Metadata reservations commit before object writes, keeping quotas atomic.
                </p>

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={addSampleFile}
                    disabled={usedGb >= 4.6}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-panel px-3 py-1.5 text-xs font-medium text-ink-1 shadow-xs transition-transform duration-150 hover:-translate-y-px active:scale-95 disabled:opacity-50"
                  >
                    <Upload className="h-3 w-3 text-accent-600 dark:text-accent-500" />+ Upload
                    sample
                  </button>
                  {files.length > INITIAL_FILES.length && (
                    <button
                      type="button"
                      onClick={resetFiles}
                      className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border bg-panel-2 px-3 py-1.5 text-xs font-medium text-ink-2 transition-colors hover:text-ink-1"
                    >
                      <RotateCcw className="h-3 w-3" />
                      Reset
                    </button>
                  )}
                </div>
              </div>

              {/* Live animated radial SVG progress ring */}
              <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
                <svg viewBox="0 0 88 88" className="h-24 w-24 -rotate-90" aria-hidden="true">
                  <circle
                    cx="44"
                    cy="44"
                    r={radius}
                    fill="none"
                    className="stroke-panel-2"
                    strokeWidth="7"
                  />
                  <circle
                    cx="44"
                    cy="44"
                    r={radius}
                    fill="none"
                    className="stroke-coral-500 transition-[stroke-dashoffset] duration-700 ease-[var(--ease-spring)]"
                    strokeWidth="7"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeOffset}
                  />
                </svg>
                <div className="absolute text-center">
                  <p className="text-xs font-bold text-ink-1 tabular-nums">
                    {usedGb.toFixed(2)} GB
                  </p>
                  <p className="text-[10px] text-ink-3">of 5 GB</p>
                </div>
              </div>
            </div>

            <div className="mt-4 space-y-2 text-xs">
              {files.map((file) => (
                <div
                  key={file.id}
                  className="row-pop-in flex items-center justify-between rounded-2xl border border-border bg-panel/70 px-3.5 py-2"
                >
                  <span className="font-mono text-ink-1">{file.name}</span>
                  <span className="inline-flex items-center gap-2 text-ink-3 tabular-nums">
                    <span>{file.sizeLabel}</span>
                    <Check className="h-3.5 w-3.5 text-up" />
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Card 4: Workers AI Durable Tasks with sliding spring segmented pill (7 cols) */}
          <div
            onPointerMove={handleSpotlight}
            className="glass-surface spotlight-card flex flex-col justify-between rounded-[26px] p-6 lg:col-span-7"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-accent-soft text-accent-600 dark:text-accent-500">
                  <Cpu className="h-5 w-5" />
                </span>
                <div>
                  <h3 className="text-lg font-semibold text-ink-1">Durable Workers AI Tasks</h3>
                  <p className="text-xs text-ink-3">
                    Owner-scoped Queue tasks with automatic credit settlement
                  </p>
                </div>
              </div>
            </div>

            <div
              role="tablist"
              aria-label="Workers AI task examples"
              className="relative mt-5 grid grid-cols-4 rounded-full border border-border bg-panel-2 p-1"
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-1 bottom-1 left-1 w-[calc((100%-0.5rem)/4)] rounded-full bg-panel shadow-xs ring-1 ring-border transition-transform duration-300 ease-[var(--ease-spring)]"
                style={{ transform: `translateX(${aiIndex * 100}%)` }}
              />
              {AI_MODE_LIST.map((mode) => {
                const selected = mode === aiMode;
                return (
                  <button
                    key={mode}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => setAiMode(mode)}
                    className={`relative z-10 cursor-pointer rounded-full px-2 py-1.5 text-center text-xs font-medium transition-colors duration-200 ${
                      selected ? "text-ink-1" : "text-ink-3 hover:text-ink-2"
                    }`}
                  >
                    {mode}
                  </button>
                );
              })}
            </div>

            <div
              key={aiMode}
              className="code-swap mt-4 rounded-[18px] border border-border bg-panel/75 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-ink-3">
                <span className="font-mono text-ink-2">{aiSpec.model}</span>
                <span className="text-up">1 credit reserved, refunded on failure</span>
              </div>
              <p className="mt-2.5 text-sm leading-relaxed text-ink-1">{aiSpec.preview}</p>
              {aiMode === "Speech" && (
                <div className="mt-3 flex items-end gap-1" aria-hidden="true">
                  {[0, 120, 240, 80, 180, 60, 220, 140, 40].map((delay, idx) => (
                    <span
                      key={idx}
                      style={{ animationDelay: `${delay}ms` }}
                      className="wave-bar h-4 w-1 rounded-full bg-coral-500/85"
                    />
                  ))}
                  <span className="ml-2 font-mono text-[11px] text-ink-3">aura-2-en.mp3</span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
