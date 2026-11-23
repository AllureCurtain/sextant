import { createDatabaseProvider } from "./resend";
import type { NewsletterProvider } from "./types";

/**
 * "local" provider: Database-backed store with no external sync. Alias for the
 * resend implementation with `notifyOnSubscribe` off — the database row is the
 * source of truth either way.
 */
export const localProvider: NewsletterProvider = createDatabaseProvider();
