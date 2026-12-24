import * as React from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "#/lib/utils";

export type CodeWellMode = "rest" | "cli" | "mcp";

export interface TriModeCodeWellProps {
  title?: string;
  rest: string;
  cli: string;
  mcp: string;
  defaultTab?: CodeWellMode;
  className?: string;
}

const MODE_OPTIONS: Array<{ id: CodeWellMode; label: string }> = [
  { id: "rest", label: "REST cURL" },
  { id: "cli", label: "sextant-admin CLI" },
  { id: "mcp", label: "Admin MCP" },
];

/**
 * Non-inverting obsidian code well presenting identical administrative operations
 * across REST cURL, sextant-admin CLI, and Admin MCP transports.
 */
export function TriModeCodeWell({
  title,
  rest,
  cli,
  mcp,
  defaultTab = "rest",
  className,
}: TriModeCodeWellProps) {
  const [activeTab, setActiveTab] = React.useState<CodeWellMode>(defaultTab);
  const [copied, setCopied] = React.useState(false);
  const timerRef = React.useRef<number | null>(null);
  const groupId = React.useId();

  const snippets: Record<CodeWellMode, string> = { rest, cli, mcp };
  const activeCode = snippets[activeTab];

  React.useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = React.useCallback(async () => {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(activeCode);
      }
      setCopied(true);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 1800);
    } catch {
      setCopied(false);
    }
  }, [activeCode]);

  return (
    <div
      className={cn(
        "overflow-hidden rounded-2xl border border-white/10 bg-[#0c0c0e] font-mono text-[#e4e4e7] shadow-sm",
        className,
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 bg-white/[0.03] px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-3">
          {title && (
            <div className="flex items-center gap-2 font-sans text-xs font-semibold text-zinc-200">
              <span className="h-1.5 w-1.5 rounded-full bg-[#e8a855]" aria-hidden="true" />
              <span>{title}</span>
            </div>
          )}
          <div
            role="tablist"
            aria-label={title ? `${title} transport modes` : "Transport modes"}
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-black/40 p-0.5"
          >
            {MODE_OPTIONS.map((option) => {
              const isSelected = activeTab === option.id;
              return (
                <button
                  key={option.id}
                  id={`${groupId}-tab-${option.id}`}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-controls={`${groupId}-panel-${option.id}`}
                  onClick={() => {
                    setActiveTab(option.id);
                    setCopied(false);
                  }}
                  className={cn(
                    "cursor-pointer rounded-full px-2.5 py-1 font-sans text-[11px] font-semibold transition-[background-color,color,box-shadow] duration-150 focus-visible:ring-2 focus-visible:ring-[#e8a855]/60 focus-visible:outline-none",
                    isSelected
                      ? "bg-white/12 text-white ring-1 ring-white/15"
                      : "text-zinc-400 hover:text-zinc-200",
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            void handleCopy();
          }}
          aria-label={copied ? "Copied snippet to clipboard" : "Copy snippet to clipboard"}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/12 bg-white/[0.04] px-2.5 py-1 font-sans text-[11px] font-semibold text-zinc-200 transition-[background-color,border-color,color] duration-150 hover:border-white/25 hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-[#e8a855]/60 focus-visible:outline-none"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-[#34d399]" aria-hidden="true" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>

      <div
        id={`${groupId}-panel-${activeTab}`}
        role="tabpanel"
        aria-labelledby={`${groupId}-tab-${activeTab}`}
      >
        <pre className="overflow-x-auto p-4 font-mono text-xs leading-relaxed text-[#e4e4e7] tabular-nums">
          <code>{activeCode}</code>
        </pre>
      </div>
    </div>
  );
}
