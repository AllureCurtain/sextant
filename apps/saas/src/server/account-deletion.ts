import { getStore } from "./data";
import { getEnv } from "./env";
import { deleteFile } from "./files";
import { userCacheKey } from "./cache";

export class AccountDeletionError extends Error {
  status: 409 | 503;

  constructor(status: 409 | 503, message: string) {
    super(message);
    this.status = status;
  }
}

export async function deleteAccount(userId: string) {
  const store = getStore();
  try {
    if (!(await store.accountDeletion.begin(userId))) {
      throw new AccountDeletionError(
        409,
        "Finish pending payments, subscriptions, uploads and generation first. Settle any credit debt. Administrator accounts cannot be deleted.",
      );
    }
    const env = getEnv();
    // Each retry removes at most ten objects; the durable marker fences new work.
    for (const file of await store.accountDeletion.files(userId)) {
      await deleteFile(store.files, env.BUCKET, file.id, userId);
    }
    if ((await store.accountDeletion.files(userId)).length) {
      throw new AccountDeletionError(409, "Deletion started. Retry to finish removing your files.");
    }
    if (env.KV) {
      const keys = await env.KV.list({ prefix: userCacheKey(userId, ""), limit: 10 });
      for (const key of keys.keys) await env.KV.delete(key.name);
      if (!keys.list_complete)
        throw new AccountDeletionError(
          409,
          "Deletion started. Retry to finish removing cached data.",
        );
    }
    if (!(await store.accountDeletion.finish(userId))) {
      throw new AccountDeletionError(
        409,
        "Deletion started. Retry after pending cleanup finishes.",
      );
    }
  } catch (error) {
    if (error instanceof AccountDeletionError) throw error;
    console.error(JSON.stringify({ event: "account_deletion_pending" }));
    throw new AccountDeletionError(503, "Account cleanup could not finish. Please retry deletion.");
  }
}
