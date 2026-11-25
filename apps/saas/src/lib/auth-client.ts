import { createAuthClient } from "better-auth/react";
import { adminClient } from "better-auth/client/plugins";

/**
 * Client-side auth. The base URL is same-origin, so no config needed in dev.
 * `adminClient` supplies plugin types; the UI uses the guarded application admin API.
 */
export const authClient = createAuthClient({
  plugins: [adminClient()],
});

export const { useSession, signIn, signUp, signOut } = authClient;
