import { Code2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { TriModeCodeWell } from "#/components/ui/code-well";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "#/components/ui/sheet";
import { cn } from "#/lib/utils";

export type AdminHeaderBadgeTone = "default" | "brass" | "up" | "warn" | "down" | "outline";

export interface AdminHeaderBadge {
  label: string;
  tone?: AdminHeaderBadgeTone;
}

export interface AdminHeaderCodeWell {
  title?: string;
  rest: string;
  cli: string;
  mcp: string;
}

export interface AdminPageHeaderProps {
  /**
   * @deprecated Ignored in the v2.0 Console Register; retained for route caller compatibility.
   */
  kicker?: string;
  title: string;
  /**
   * @deprecated Ignored in the v2.0 Console Register; retained for route caller compatibility.
   */
  accent?: string;
  description?: string;
  badges?: AdminHeaderBadge[];
  actions?: ReactNode;
  codeWell?: AdminHeaderCodeWell;
  className?: string;
}

/**
 * Compact Console-Register page header shared across admin views.
 * Pairs crisp 20px sans-serif typography with tabular status badges,
 * primary actions, and an optional slide-over developer command drawer.
 */
export function AdminPageHeader({
  title,
  description,
  badges,
  actions,
  codeWell,
  className,
}: AdminPageHeaderProps) {
  const [codeOpen, setCodeOpen] = useState(false);
  const hasRightCluster = Boolean(badges?.length) || Boolean(actions) || Boolean(codeWell);

  return (
    <>
      <header
        className={cn(
          "mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between select-none",
          className,
        )}
      >
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight text-ink-1">{title}</h1>
          {description && (
            <p className="mt-0.5 max-w-2xl text-[13px] leading-relaxed text-ink-3">{description}</p>
          )}
        </div>

        {hasRightCluster && (
          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            {badges?.map((badge) => (
              <Badge
                key={badge.label}
                variant={badge.tone ?? "default"}
                className="font-mono tabular-nums"
              >
                {badge.label}
              </Badge>
            ))}
            {actions}
            {codeWell && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                aria-label="API / CLI / MCP"
                title="Inspect REST, CLI & MCP commands"
                onClick={() => setCodeOpen(true)}
              >
                <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            )}
          </div>
        )}
      </header>

      {codeWell && (
        <Sheet open={codeOpen} onOpenChange={setCodeOpen}>
          <SheetContent side="right" aria-label="Developer commands">
            <SheetHeader>
              <SheetTitle>{codeWell.title ?? `${title} · Developer commands`}</SheetTitle>
              <SheetDescription>
                Execute equivalent operations across REST cURL, sextant-admin CLI, and Admin MCP.
              </SheetDescription>
            </SheetHeader>
            <TriModeCodeWell
              title={codeWell.title}
              rest={codeWell.rest}
              cli={codeWell.cli}
              mcp={codeWell.mcp}
            />
          </SheetContent>
        </Sheet>
      )}
    </>
  );
}
