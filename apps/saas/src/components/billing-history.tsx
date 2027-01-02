import { capabilities } from "@sextant/site-config";
import { privateQueryKey, useAccountId } from "#/lib/private-query";
import { useEffect } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { BillingOrder, LedgerEntry } from "#/server/api";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";

async function read<T>(path: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(path, { signal });
  if (!response.ok) throw new Error("Could not load this order or history");
  return response.json();
}
const money = (order: BillingOrder) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: order.currency }).format(
    order.amountCents / 100,
  );
const labels: Record<string, string> = {
  creating: "Waiting for checkout",
  pending: "Waiting for payment confirmation",
  paid: "Payment confirmed",
  failed: "Payment failed",
  expired: "Checkout expired",
  partially_refunded: "Partially refunded",
  refunded: "Refunded",
};

export function BillingHistory({
  currentOrder,
  cancelled,
}: {
  currentOrder?: string;
  cancelled?: boolean;
}) {
  const client = useQueryClient();
  const ownerId = useAccountId();
  const order = useQuery<{ order: BillingOrder }>({
    queryKey: privateQueryKey("order", ownerId, currentOrder),
    meta: { private: true, ownerId },
    enabled: capabilities.billing && Boolean(ownerId && currentOrder),
    queryFn: ({ signal }) => read(`/api/orders/${encodeURIComponent(currentOrder!)}`, signal),
    retry: false,
    refetchInterval: (query) =>
      ["creating", "pending"].includes(query.state.data?.order.status ?? "pending") ? 1500 : false,
  });
  const orders = useQuery<{ orders: BillingOrder[] }>({
    queryKey: privateQueryKey("orders", ownerId),
    meta: { private: true, ownerId },
    enabled: capabilities.billing && Boolean(ownerId),
    queryFn: ({ signal }) => read("/api/orders", signal),
  });
  const ledger = useQuery<{ entries: LedgerEntry[] }>({
    queryKey: privateQueryKey("credit-ledger", ownerId),
    meta: { private: true, ownerId },
    enabled: capabilities.credits && Boolean(ownerId),
    queryFn: ({ signal }) => read("/api/credits/ledger", signal),
  });
  const status = order.data?.order.status;

  useEffect(() => {
    if (!status) return;
    for (const queryKey of [["entitlement"], ["credit-ledger"], ["orders"]])
      void client.invalidateQueries({ queryKey });
  }, [status, client]);

  return (
    <>
      {capabilities.billing && currentOrder && (
        <Card className="mt-5 border-coral-500/35" aria-label="Current order">
          <CardHeader>
            <CardTitle>Current order</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {order.error ? (
              <p role="alert" className="text-down">
                Could not load this order. Check that you are signed in to the correct account.
              </p>
            ) : (
              <>
                <p
                  role="status"
                  className={`font-semibold ${status === "paid" ? "text-up" : "text-ink-1"}`}
                >
                  {status ? labels[status] : "Loading order…"}
                </p>
                {order.data && (
                  <p className="font-mono text-xs text-ink-2 tabular-nums">
                    {order.data.order.productName} · List price {money(order.data.order)}
                    {capabilities.credits
                      ? ` · ${order.data.order.credits.toLocaleString("en-US")} credits`
                      : ""}
                  </p>
                )}
                {cancelled && ["creating", "pending"].includes(status ?? "") && (
                  <p className="text-ink-2">
                    {capabilities.credits
                      ? "Checkout was left before confirmation. Credits are added only after payment is settled."
                      : "Checkout was left before confirmation. Your plan updates only after payment is settled."}
                  </p>
                )}
                {status === "pending" && (
                  <p className="text-ink-3">
                    Your browser may return before the signed payment notification arrives. This
                    order updates automatically.
                  </p>
                )}
                <p className="font-mono text-xs break-all text-ink-3 select-text">
                  Order {currentOrder}
                </p>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {capabilities.billing && (
        <Card className="mt-5">
          <CardHeader>
            <CardTitle>Orders</CardTitle>
          </CardHeader>
          <CardContent>
            {orders.error ? (
              <p role="alert" className="text-sm text-down">
                Could not load orders.
              </p>
            ) : !orders.data?.orders.length ? (
              <p className="text-sm text-ink-3">
                No orders yet.{" "}
                <Link
                  to="/pricing"
                  className="font-medium text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors duration-150 hover:text-coral-600 dark:hover:text-coral-500"
                >
                  View products
                </Link>
              </p>
            ) : (
              <div className="-mx-5 overflow-x-auto">
                <table className="w-full min-w-[460px] text-left text-sm">
                  <thead>
                    <tr className="border-y border-border bg-panel-2/50 text-[11px] font-medium text-ink-3 select-none">
                      <th className="h-9 px-5 text-left font-medium">Product</th>
                      <th className="h-9 px-4 text-right font-medium tabular-nums">List price</th>
                      <th className="h-9 px-5 text-left font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {orders.data.orders.map((item) => (
                      <tr
                        key={item.id}
                        className="transition-colors duration-150 hover:bg-ink-1/[0.025] dark:hover:bg-white/[0.03]"
                      >
                        <td className="px-5 py-2.5 font-medium text-ink-1">
                          <Link
                            to="/dashboard"
                            search={{ order: item.id }}
                            className="underline decoration-border-strong underline-offset-4 transition-colors duration-150 select-text hover:text-coral-600 dark:hover:text-coral-500"
                          >
                            {item.productName}
                          </Link>
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs text-ink-2 tabular-nums">
                          {money(item)}
                        </td>
                        <td className="px-5 py-2.5 text-xs text-ink-2">{labels[item.status]}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {capabilities.credits && (
        <Card className="mt-5">
          <CardHeader>
            <CardTitle>Credit ledger</CardTitle>
          </CardHeader>
          <CardContent>
            {ledger.error ? (
              <p role="alert" className="text-sm text-down">
                Could not load credit history.
              </p>
            ) : (
              <div className="-mx-5 overflow-x-auto">
                <table
                  className="w-full min-w-[500px] text-left text-sm"
                  aria-label="Credit ledger"
                >
                  <thead>
                    <tr className="border-y border-border bg-panel-2/50 text-[11px] font-medium text-ink-3 select-none">
                      <th className="h-9 px-5 text-left font-medium">Entry</th>
                      <th className="h-9 px-4 text-right font-medium tabular-nums">Change</th>
                      <th className="h-9 px-4 text-right font-medium tabular-nums">Balance</th>
                      <th className="h-9 px-5 text-right font-medium tabular-nums">Debt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {ledger.data?.entries.map((entry) => (
                      <tr
                        key={entry.id}
                        className="transition-colors duration-150 hover:bg-ink-1/[0.025] dark:hover:bg-white/[0.03]"
                      >
                        <td className="px-5 py-2.5 font-mono text-xs text-ink-1 select-text">
                          {entry.kind.replaceAll("_", " ")}
                          {entry.action && ` · ${entry.action}`}
                        </td>
                        <td
                          className={`px-4 py-2.5 text-right font-mono text-xs font-semibold tabular-nums ${
                            entry.amount > 0 ? "text-up" : "text-ink-2"
                          }`}
                        >
                          {entry.amount > 0 ? "+" : ""}
                          {entry.amount}
                        </td>
                        <td className="px-4 py-2.5 text-right font-mono text-xs text-ink-1 tabular-nums">
                          {entry.balanceAfter}
                        </td>
                        <td className="px-5 py-2.5 text-right font-mono text-xs text-ink-3 tabular-nums">
                          {entry.debtAfter}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      )}
    </>
  );
}
