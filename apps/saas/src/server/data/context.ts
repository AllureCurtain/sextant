import { AsyncLocalStorage } from "node:async_hooks";
import { waitUntil } from "cloudflare:workers";

interface DataContext {
  resources: Map<string, unknown>;
  pending: Set<Promise<unknown>>;
  close: (() => Promise<void>)[];
}
const contexts = new AsyncLocalStorage<DataContext>();

export function dataContext() {
  const context = contexts.getStore();
  if (!context) throw new Error("Database access requires a request context");
  return context;
}

/** Retain database resources until registered background operations complete. */
export function deferDataWork(task: Promise<unknown>) {
  const context = dataContext();
  context.pending.add(task);
  const settled = task.finally(() => context.pending.delete(task));
  waitUntil(settled);
}

export function withDataContext<T>(run: () => Promise<T>): Promise<T> {
  const context: DataContext = { resources: new Map(), pending: new Set(), close: [] };
  return contexts.run(context, async () => {
    try {
      return await run();
    } finally {
      waitUntil(
        (async () => {
          while (context.pending.size) await Promise.allSettled([...context.pending]);
          await Promise.allSettled(context.close.map((close) => close()));
        })(),
      );
    }
  });
}
