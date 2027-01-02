import { useEffect, useState, type ReactNode } from "react";

export interface DelayedProps {
  delayMs?: number;
  fallback?: ReactNode;
  children: ReactNode;
}

/**
 * Delays rendering loading skeletons or spinners by `delayMs` so fast responses
 * complete without visual flash.
 */
export function Delayed({ delayMs = 150, fallback = null, children }: DelayedProps): ReactNode {
  const [ready, setReady] = useState(false);

  useEffect(() => {
    setReady(false);
    const timerId = window.setTimeout(
      () => {
        setReady(true);
      },
      Math.max(0, delayMs),
    );
    return () => {
      window.clearTimeout(timerId);
    };
  }, [delayMs]);

  return ready ? children : fallback;
}
