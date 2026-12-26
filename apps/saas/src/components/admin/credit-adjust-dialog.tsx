import { useQueryClient } from "@tanstack/react-query";
import { Terminal } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { TriModeCodeWell } from "#/components/ui/code-well";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "#/components/ui/dialog";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import type { AdminCreditAdjustInput } from "#/lib/admin-contract";

interface DryRunPreviewPayload {
  dryRun: true;
  operation: string;
  riskTier: "L2" | "L3";
  willRequireApproval: boolean;
  preview: {
    userFound: boolean;
    userId: string;
    delta: number;
    currentCredits: number | null;
    currentDebt: number | null;
    allowDebt: boolean;
    expiresInDays: number | null;
  };
}

interface AdjustSuccessPayload {
  ok: true;
  userId: string;
  delta: number;
  ledgerId: string;
  balanceAfter: number;
  debtAfter: number;
  expiresAt: number | null;
}

export interface CreditAdjustDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultUserId?: string;
  userEmail?: string;
  onAdjusted?: () => void;
}

const INVALIDATED_SCOPES = new Set([
  "admin-users",
  "admin-user",
  "admin-overview",
  "admin-reports",
]);

function shellQuote(value: string): string {
  if (/^[a-zA-Z0-9._:@/,+-]+$/.test(value)) return value;
  return `'${value.replaceAll("'", "'\\''")}'`;
}

function buildCreditAdjustSnippets({
  userId,
  deltaInput,
  reason,
  expiresInDaysInput,
  allowDebt,
}: {
  userId: string;
  deltaInput: string;
  reason: string;
  expiresInDaysInput: string;
  allowDebt: boolean;
}) {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://your-saas.workers.dev";
  const resolvedUserId = userId.trim() || "<user_id>";
  const parsedDelta = deltaInput.trim() === "" ? NaN : Number(deltaInput);
  const resolvedDelta = Number.isInteger(parsedDelta) && parsedDelta !== 0 ? parsedDelta : 50;
  const resolvedReason = reason.trim() || "Support goodwill adjustment";

  let resolvedExpiresInDays: number | null = null;
  if (resolvedDelta > 0 && expiresInDaysInput.trim() !== "") {
    const parsedDays = Number(expiresInDaysInput);
    if (Number.isInteger(parsedDays) && parsedDays >= 1 && parsedDays <= 3650) {
      resolvedExpiresInDays = parsedDays;
    }
  }
  const resolvedAllowDebt = resolvedDelta < 0 && allowDebt;

  const restPayload: Record<string, unknown> = {
    userId: resolvedUserId,
    delta: resolvedDelta,
    reason: resolvedReason,
  };
  if (resolvedExpiresInDays !== null) {
    restPayload.expiresInDays = resolvedExpiresInDays;
  }
  if (resolvedAllowDebt) {
    restPayload.allowDebt = true;
  }

  const restJson = JSON.stringify(restPayload, null, 2).replaceAll("'", "'\\''");
  const rest = [
    `curl -sS -X POST "${origin}/api/admin/credits/adjust" \\`,
    `  -H "Authorization: Bearer $SEXTANT_ADMIN_KEY" \\`,
    `  -H "Idempotency-Key: $(uuidgen)" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -d '${restJson}'`,
  ].join("\n");

  const cliParts = [
    "pnpm admin credits adjust",
    `--user ${shellQuote(resolvedUserId)}`,
    resolvedDelta < 0 ? `--delta=${resolvedDelta}` : `--delta ${resolvedDelta}`,
    `--reason ${shellQuote(resolvedReason)}`,
  ];
  if (resolvedExpiresInDays !== null) {
    cliParts.push(`--ttl-days ${resolvedExpiresInDays}`);
  }
  if (resolvedAllowDebt) {
    cliParts.push("--allow-debt");
  }
  const cli = cliParts.join(" ");

  const mcpArgs: Record<string, unknown> = {
    ...restPayload,
    idempotencyKey: "credits-adjust-001",
  };
  const mcpBody = JSON.stringify(
    {
      jsonrpc: "2.0",
      id: 1,
      method: "tools/call",
      params: {
        name: "admin_credits_adjust",
        arguments: mcpArgs,
      },
    },
    null,
    2,
  ).replaceAll("'", "'\\''");
  const mcp = [
    `curl -sS -X POST "${origin}/api/admin/mcp" \\`,
    `  -H "Authorization: Bearer $SEXTANT_ADMIN_KEY" \\`,
    `  -H "Content-Type: application/json" \\`,
    `  -H "Accept: application/json, text/event-stream" \\`,
    `  -d '${mcpBody}'`,
  ].join("\n");

  return { rest, cli, mcp };
}

/**
 * Dialog for integer credit grants and debits via POST /api/admin/credits/adjust.
 * Supports non-mutating dry-run previews, idempotent live application, and
 * collapsible REST / CLI / MCP automation snippets.
 */
export function CreditAdjustDialog({
  open,
  onOpenChange,
  defaultUserId,
  userEmail,
  onAdjusted,
}: CreditAdjustDialogProps) {
  const queryClient = useQueryClient();
  const [userId, setUserId] = useState(defaultUserId ?? "");
  const [deltaInput, setDeltaInput] = useState("");
  const [reason, setReason] = useState("");
  const [expiresInDaysInput, setExpiresInDaysInput] = useState("");
  const [allowDebt, setAllowDebt] = useState(false);
  const [showCodeWell, setShowCodeWell] = useState(false);
  const [busyMode, setBusyMode] = useState<"preview" | "apply" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<DryRunPreviewPayload | null>(null);

  useEffect(() => {
    setShowCodeWell(false);
    if (open) {
      setUserId(defaultUserId ?? "");
      setDeltaInput("");
      setReason("");
      setExpiresInDaysInput("");
      setAllowDebt(false);
      setError(null);
      setPreview(null);
      setBusyMode(null);
    }
  }, [open, defaultUserId]);

  const codeSnippets = useMemo(
    () =>
      buildCreditAdjustSnippets({
        userId,
        deltaInput,
        reason,
        expiresInDaysInput,
        allowDebt,
      }),
    [userId, deltaInput, reason, expiresInDaysInput, allowDebt],
  );

  const parsedDelta = deltaInput.trim() === "" ? NaN : Number(deltaInput);
  const isPositiveDelta = Number.isInteger(parsedDelta) && parsedDelta > 0;
  const isNegativeDelta = Number.isInteger(parsedDelta) && parsedDelta < 0;

  function buildPayload(dryRun: boolean): AdminCreditAdjustInput | string {
    const trimmedUserId = userId.trim();
    if (!trimmedUserId) return "Target user ID is required.";
    if (!Number.isInteger(parsedDelta) || parsedDelta === 0 || Math.abs(parsedDelta) > 1_000_000) {
      return "Delta must be a non-zero integer within ±1,000,000.";
    }
    const trimmedReason = reason.trim();
    if (!trimmedReason) return "Provide a reason for this adjustment.";
    if (trimmedReason.length > 240) return "Reason must be 240 characters or fewer.";

    let expiresInDays: number | null = null;
    if (parsedDelta > 0 && expiresInDaysInput.trim() !== "") {
      const parsedDays = Number(expiresInDaysInput);
      if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 3650) {
        return "Expiration must be an integer between 1 and 3,650 days.";
      }
      expiresInDays = parsedDays;
    }

    return {
      userId: trimmedUserId,
      delta: parsedDelta,
      reason: trimmedReason,
      expiresInDays,
      allowDebt: parsedDelta < 0 ? allowDebt : false,
      dryRun,
    };
  }

  async function runAdjustment(dryRun: boolean) {
    if (busyMode) return;
    const payload = buildPayload(dryRun);
    if (typeof payload === "string") {
      setError(payload);
      return;
    }

    setBusyMode(dryRun ? "preview" : "apply");
    setError(null);
    try {
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
        Accept: "application/json",
      };
      if (!dryRun) {
        headers["Idempotency-Key"] = crypto.randomUUID();
      }
      const response = await fetch("/api/admin/credits/adjust", {
        method: "POST",
        headers,
        body: JSON.stringify(payload),
      });
      const data = (await response.json().catch(() => ({}))) as
        DryRunPreviewPayload | AdjustSuccessPayload | { error?: string };
      if (!response.ok) {
        throw new Error(
          "error" in data && typeof data.error === "string"
            ? data.error
            : "Credit adjustment failed.",
        );
      }

      if (dryRun) {
        setPreview(data as DryRunPreviewPayload);
        return;
      }

      const applied = data as AdjustSuccessPayload;
      const predicate = (q: { queryKey: readonly unknown[] }) =>
        typeof q.queryKey[0] === "string" && INVALIDATED_SCOPES.has(q.queryKey[0]);
      await queryClient.cancelQueries({ predicate });
      await queryClient.invalidateQueries({ predicate });

      const signedDelta = applied.delta > 0 ? `+${applied.delta}` : String(applied.delta);
      toast.success(
        `Credits adjusted (${signedDelta} cr). Balance is now ${applied.balanceAfter.toLocaleString()} cr.`,
      );
      onAdjusted?.();
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Credit adjustment failed.");
    } finally {
      setBusyMode(null);
    }
  }

  const projectedBalance =
    preview && preview.preview.currentCredits !== null
      ? Math.max(0, preview.preview.currentCredits + preview.preview.delta)
      : null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Adjust credits</DialogTitle>
          <DialogDescription>
            {userEmail
              ? `Grant or debit integer credit units for ${userEmail}.`
              : "Grant or debit integer credit units for an account. All changes are audited."}
          </DialogDescription>
        </DialogHeader>

        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            void runAdjustment(false);
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="credit-adjust-user-id">Target User ID</Label>
            <Input
              id="credit-adjust-user-id"
              value={userId}
              onChange={(event) => {
                setUserId(event.target.value);
                setPreview(null);
              }}
              placeholder="usr_…"
              className="font-mono text-xs"
              maxLength={128}
              required
              disabled={busyMode !== null}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="credit-adjust-delta">Delta (integer units)</Label>
              <Input
                id="credit-adjust-delta"
                type="number"
                step={1}
                value={deltaInput}
                onChange={(event) => {
                  setDeltaInput(event.target.value);
                  setPreview(null);
                }}
                placeholder="e.g. 50 or -25"
                className="font-mono tabular-nums"
                required
                disabled={busyMode !== null}
              />
            </div>

            {isPositiveDelta && (
              <div className="space-y-1.5">
                <Label htmlFor="credit-adjust-expires">Expires in days (optional)</Label>
                <Input
                  id="credit-adjust-expires"
                  type="number"
                  min={1}
                  max={3650}
                  step={1}
                  value={expiresInDaysInput}
                  onChange={(event) => {
                    setExpiresInDaysInput(event.target.value);
                    setPreview(null);
                  }}
                  placeholder="No expiry"
                  className="font-mono tabular-nums"
                  disabled={busyMode !== null}
                />
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="credit-adjust-reason">Reason</Label>
            <Input
              id="credit-adjust-reason"
              value={reason}
              onChange={(event) => {
                setReason(event.target.value);
                setPreview(null);
              }}
              placeholder="Support goodwill, billing correction, or abuse recovery"
              maxLength={240}
              required
              disabled={busyMode !== null}
            />
          </div>

          {isNegativeDelta && (
            <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-border bg-panel-2/50 p-3 text-xs text-ink-2">
              <input
                type="checkbox"
                className="mt-0.5 accent-coral-500"
                checked={allowDebt}
                onChange={(event) => {
                  setAllowDebt(event.target.checked);
                  setPreview(null);
                }}
                disabled={busyMode !== null}
              />
              <span>
                <span className="font-semibold text-ink-1">Allow debt balance</span> — permit this
                debit even when the account holds fewer spendable credits than the deduction.
              </span>
            </label>
          )}

          <div className="space-y-3">
            <Button
              type="button"
              variant={showCodeWell ? "primary" : "outline"}
              size="sm"
              className="h-9"
              aria-expanded={showCodeWell}
              onClick={() => setShowCodeWell((prev) => !prev)}
            >
              <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
              <span>API / CLI / MCP</span>
            </Button>

            {showCodeWell && (
              <TriModeCodeWell
                title="Adjust credits · live command"
                rest={codeSnippets.rest}
                cli={codeSnippets.cli}
                mcp={codeSnippets.mcp}
              />
            )}
          </div>

          {preview && (
            <div
              role="status"
              className="space-y-2 rounded-2xl border border-border bg-panel-2/65 p-3.5 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="label-caps text-ink-3">Dry-run preview</span>
                <Badge variant={preview.preview.userFound ? "up" : "down"}>
                  {preview.preview.userFound ? "Account found" : "Account not found"}
                </Badge>
              </div>
              <dl className="grid grid-cols-2 gap-2 pt-1 font-mono tabular-nums">
                <div>
                  <dt className="font-sans text-[11px] text-ink-3">Current balance</dt>
                  <dd className="text-ink-1">
                    {preview.preview.currentCredits !== null
                      ? `${preview.preview.currentCredits.toLocaleString()} cr`
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="font-sans text-[11px] text-ink-3">Adjustment</dt>
                  <dd className={preview.preview.delta > 0 ? "text-up" : "text-down"}>
                    {preview.preview.delta > 0
                      ? `+${preview.preview.delta.toLocaleString()}`
                      : preview.preview.delta.toLocaleString()}{" "}
                    cr
                  </dd>
                </div>
                <div>
                  <dt className="font-sans text-[11px] text-ink-3">Current debt</dt>
                  <dd className="text-ink-2">
                    {preview.preview.currentDebt !== null
                      ? `${preview.preview.currentDebt.toLocaleString()} cr`
                      : "—"}
                  </dd>
                </div>
                <div>
                  <dt className="font-sans text-[11px] text-ink-3">Projected balance</dt>
                  <dd className="font-semibold text-ink-1">
                    {projectedBalance !== null ? `${projectedBalance.toLocaleString()} cr` : "—"}
                  </dd>
                </div>
              </dl>
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-down">
              {error}
            </p>
          )}

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={busyMode !== null}
              onClick={() => void runAdjustment(true)}
            >
              {busyMode === "preview" ? "Previewing…" : "Preview (dry run)"}
            </Button>
            <Button type="submit" disabled={busyMode !== null}>
              {busyMode === "apply" ? "Applying…" : "Apply adjustment"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
