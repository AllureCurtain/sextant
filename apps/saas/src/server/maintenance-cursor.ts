/** Persist scan progress without spending KV mutations on idle scans. */
export async function saveMaintenanceCursor(
  kv: Pick<KVNamespace, "put" | "delete"> | undefined,
  key: string,
  previous: string | undefined,
  next: string | undefined,
) {
  if (!kv || previous === next) return;
  if (next) await kv.put(key, next);
  else if (previous) await kv.delete(key);
}
