/** Page-memory only: short-lived tokens never outlive their consenting identity. */
export function preparedHandoffs(
  create: (id: string, campaign: string, signal: AbortSignal) => Promise<string | null>,
  now = Date.now,
) {
  let generation = 0;
  const entries = new Map<
    string,
    { id: string; expires: number; controller: AbortController; token: Promise<string | null> }
  >();
  return {
    clear() {
      ++generation;
      for (const entry of entries.values()) entry.controller.abort();
      entries.clear();
    },
    get(id: string, campaign: string): Promise<string | null> {
      const previous = entries.get(campaign);
      if (previous?.id === id && previous.expires > now()) return previous.token;
      previous?.controller.abort();
      const revision = generation;
      const controller = new AbortController();
      // Server tokens expire after five minutes. Start conservatively at request time.
      const expires = now() + 240_000;
      const entry = {
        id,
        expires,
        controller,
        token: create(id, campaign, controller.signal)
          .then((token) =>
            revision === generation && !controller.signal.aborted && expires > now() ? token : null,
          )
          .catch(() => null),
      };
      entries.set(campaign, entry);
      // A failed preparation may be retried by a later user action, never in a loop.
      void entry.token.then((token) => {
        if (!token && entries.get(campaign) === entry) entries.delete(campaign);
      });
      return entry.token;
    },
  };
}

/** Navigation keeps its existing budget even when a preparation is still pending. */
export async function withinClickBudget(token: Promise<string | null>): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      token,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), 1500);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
