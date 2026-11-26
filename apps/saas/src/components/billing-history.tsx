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
        <Card className="mt-6" aria-label="Current order">
          <CardHeader>
            <CardTitle>Current order</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {order.error ? (
              <p role="alert">
                Could not load this order. Check that you are signed in to the correct account.
              </p>
            ) : (
              <>
                <p role="status">{status ? labels[status] : "Loading order…"}</p>
                {order.data && (
                  <p>
                    {order.data.order.productName} · {money(order.data.order)} ·{" "}
                    {order.data.order.credits.toLocaleString("en-US")} credits
                  </p>
                )}
                {cancelled && ["creating", "pending"].includes(status ?? "") && (
                  <p>
                    Checkout was left before confirmation. Credits are added only after payment is
                    settled.
                  </p>
                )}
                {status === "pending" && (
                  <p>
                    Your browser may return before the signed payment notification arrives. This
                    order updates automatically.
                  </p>
                )}
                <p className="break-all text-xs text-ink-3">Order {currentOrder}</p>
              </>
            )}
          </CardContent>
        </Card>
      )}
      {capabilities.billing && (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Orders</CardTitle>
          </CardHeader>
          <CardContent>
            {orders.error ? (
              <p role="alert">Could not load orders.</p>
            ) : !orders.data?.orders.length ? (
              <p>
                No orders yet.{" "}
                <Link to="/pricing" className="underline">
                  View products
                </Link>
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr>
                      <th className="p-2">Product</th>
                      <th className="p-2">Amount</th>
                      <th className="p-2">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.data.orders.map((item) => (
                      <tr key={item.id}>
                        <td className="p-2">
                          <Link to="/dashboard" search={{ order: item.id }} className="underline">
                            {item.productName}
                          </Link>
                        </td>
                        <td className="p-2">{money(item)}</td>
                        <td className="p-2">{labels[item.status]}</td>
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
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Credit ledger</CardTitle>
          </CardHeader>
          <CardContent>
            {ledger.error ? (
              <p role="alert">Could not load credit history.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm" aria-label="Credit ledger">
                  <thead>
                    <tr>
                      <th className="p-2">Entry</th>
                      <th className="p-2">Change</th>
                      <th className="p-2">Balance</th>
                      <th className="p-2">Debt</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger.data?.entries.map((entry) => (
                      <tr key={entry.id}>
                        <td className="p-2">
                          {entry.kind.replaceAll("_", " ")}
                          {entry.action && ` · ${entry.action}`}
                        </td>
                        <td className="p-2 tabular-nums">
                          {entry.amount > 0 ? "+" : ""}
                          {entry.amount}
                        </td>
                        <td className="p-2 tabular-nums">{entry.balanceAfter}</td>
                        <td className="p-2 tabular-nums">{entry.debtAfter}</td>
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
