import { createContext, useContext, useEffect, type ReactNode } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { authClient } from "./auth-client";

const AccountContext = createContext<string | undefined>(undefined);

export function useAccountId() {
  return useContext(AccountContext);
}

export function privateQueryKey(scope: string, ownerId: string | undefined, ...parts: unknown[]) {
  return [scope, ownerId ?? null, ...parts];
}

export async function refreshPrivateQuery(
  client: QueryClient,
  scope: string,
  ownerId: string | undefined,
) {
  const filters = { queryKey: privateQueryKey(scope, ownerId) };
  // Invalidation reuses an initial fetch with no cached data. Cancel it first
  // so a response started before a mutation cannot hide that mutation's result.
  await client.cancelQueries(filters);
  await client.invalidateQueries(filters);
}

export async function clearPrivateQueries(client: QueryClient) {
  const filters = {
    predicate: (query: { meta?: Record<string, unknown> }) => query.meta?.private === true,
  };
  await client.cancelQueries(filters);
  client.removeQueries(filters);
}

/** Remount private form state and discard requests belonging to a previous account. */
export function AccountBoundary({ children }: { children: ReactNode }) {
  const ownerId = authClient.useSession().data?.user.id;
  const client = useQueryClient();
  useEffect(() => {
    const filters = {
      predicate: (query: { meta?: Record<string, unknown> }) =>
        query.meta?.private === true && query.meta.ownerId !== ownerId,
    };
    void client.cancelQueries(filters);
    client.removeQueries(filters);
  }, [client, ownerId]);
  // Private observers and cache cleanup share one identity snapshot.
  return (
    <AccountContext.Provider key={ownerId ?? "anonymous"} value={ownerId}>
      {children}
    </AccountContext.Provider>
  );
}
