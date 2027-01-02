import { useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, Ticket } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { Badge } from "#/components/ui/badge";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { Skeleton } from "#/components/ui/skeleton";
import { useCreditRedemptions } from "#/lib/api";
import { refreshPrivateQuery, useAccountId } from "#/lib/private-query";
import type { RedeemCodeResponse } from "#/server/api";

interface RedemptionSuccessState {
  credits: number;
  codeName: string;
  total: number;
  replayed: boolean;
}

function formatShortDate(timestamp: number): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(timestamp));
}

export function RedeemCodeCard() {
  const ownerId = useAccountId();
  const queryClient = useQueryClient();
  const {
    data: redemptionsData,
    isLoading: redemptionsLoading,
    isError: redemptionsError,
  } = useCreditRedemptions();

  const attemptKeyRef = useRef<string | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<RedemptionSuccessState | null>(null);

  function handleCodeChange(nextValue: string) {
    setCode(nextValue);
    attemptKeyRef.current = crypto.randomUUID();
    if (error) setError(null);
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmed = code.trim();
    if (!trimmed || busy) return;

    if (!attemptKeyRef.current) {
      attemptKeyRef.current = crypto.randomUUID();
    }

    setBusy(true);
    setError(null);
    setSuccess(null);

    try {
      const res = await fetch("/api/credits/redeem", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": attemptKeyRef.current,
        },
        body: JSON.stringify({ code: trimmed }),
      });

      const data = (await res.json().catch(() => ({}))) as Partial<RedeemCodeResponse> & {
        error?: string;
      };

      if (!res.ok || !data.ok || !data.receipt) {
        setError(data.error ?? "Invalid or unavailable redemption code");
        return;
      }

      attemptKeyRef.current = crypto.randomUUID();
      setCode("");
      setSuccess({
        credits: data.receipt.credits,
        codeName: data.receipt.codeName,
        total: data.credits ?? data.receipt.credits,
        replayed: Boolean(data.replayed),
      });

      await Promise.all([
        refreshPrivateQuery(queryClient, "entitlement", ownerId),
        refreshPrivateQuery(queryClient, "credit-lots", ownerId),
        refreshPrivateQuery(queryClient, "credit-redemptions", ownerId),
        refreshPrivateQuery(queryClient, "credit-ledger", ownerId),
        queryClient.invalidateQueries({ queryKey: ["credit-ledger"] }),
      ]);
    } catch {
      setError("Could not redeem code right now. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  const redemptions = redemptionsData?.redemptions ?? [];

  return (
    <Card>
      <CardHeader>
        <CardTitle>Redeem code</CardTitle>
        <CardDescription>
          Apply a promotional or voucher code to add a bounded credit lot to your balance.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <form
          onSubmit={(e) => {
            void handleSubmit(e);
          }}
          className="space-y-3"
        >
          <div className="flex flex-wrap items-end gap-2.5">
            <div className="min-w-52 flex-1 space-y-1.5">
              <Label htmlFor="redemption-code-input" className="select-none">
                Redemption code
              </Label>
              <Input
                id="redemption-code-input"
                value={code}
                onChange={(e) => handleCodeChange(e.target.value)}
                placeholder="SXT-XXXX-XXXX-XXXX"
                className="font-mono uppercase"
                autoComplete="off"
                spellCheck={false}
                maxLength={64}
                disabled={busy}
                required
              />
            </div>
            <Button type="submit" variant="primary" disabled={busy || !code.trim()}>
              <Ticket className="h-4 w-4 text-coral-500" aria-hidden="true" />
              {busy ? "Redeeming…" : "Redeem"}
            </Button>
          </div>

          {error && (
            <p role="alert" className="text-sm text-down">
              {error}
            </p>
          )}

          {success && (
            <div
              data-testid="redeem-success"
              aria-live="polite"
              className="flex items-start gap-2.5 rounded-xl border border-up/30 bg-up/10 px-3.5 py-2.5 text-sm text-ink-1"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-up" aria-hidden="true" />
              <p className="leading-snug">
                <span className="font-semibold select-text">{success.codeName}</span>{" "}
                {success.replayed ? "already applied" : "redeemed"}:{" "}
                <span className="font-mono font-semibold text-up tabular-nums">
                  +{success.credits.toLocaleString("en-US")}
                </span>{" "}
                credit{success.credits === 1 ? "" : "s"}. New balance:{" "}
                <span className="font-mono font-semibold tabular-nums">
                  {success.total.toLocaleString("en-US")}
                </span>
                .
              </p>
            </div>
          )}
        </form>

        <div className="space-y-2.5 border-t border-border pt-3.5">
          <h4 className="text-xs font-medium text-ink-3 select-none">Recent redemptions</h4>

          {redemptionsLoading && (
            <div className="space-y-2">
              <Skeleton className="h-20 w-full rounded-xl" />
            </div>
          )}

          {redemptionsError && (
            <p role="alert" className="text-sm text-down">
              Could not load redemption history.
            </p>
          )}

          {!redemptionsLoading && !redemptionsError && redemptions.length === 0 && (
            <p className="text-sm text-ink-3">No codes redeemed yet.</p>
          )}

          {!redemptionsLoading && !redemptionsError && redemptions.length > 0 && (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-panel-2/25">
              {redemptions.map((receipt) => (
                <li
                  key={receipt.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs transition-colors duration-150 hover:bg-panel-2/45"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="truncate font-medium text-ink-1 select-text">
                      {receipt.codeName}
                    </p>
                    <p className="font-mono text-[11px] text-ink-3 tabular-nums">
                      {formatShortDate(receipt.createdAt)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge variant={receipt.lotExpiresAt ? "brass" : "up"}>
                      {receipt.lotExpiresAt
                        ? `Expires ${formatShortDate(receipt.lotExpiresAt)}`
                        : "Perpetual"}
                    </Badge>
                    <span className="font-mono font-semibold text-up tabular-nums">
                      +{receipt.credits.toLocaleString("en-US")} credits
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </CardContent>
    </Card>
  );
}
