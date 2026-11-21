import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
/** Keep credential submission disabled until React has attached the handlers. */
export function useHydrated() {
  return useSyncExternalStore(
    subscribe,
    () => true,
    () => false,
  );
}
