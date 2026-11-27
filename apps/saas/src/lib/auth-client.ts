import { announceChatReset } from "./chat-widget";
import { createAuthClient } from "better-auth/react";
import { adminClient } from "better-auth/client/plugins";

/**
 * Client-side auth. The base URL is same-origin, so no config needed in dev.
 * `adminClient` supplies plugin types; the UI uses the guarded application admin API.
 */
export const authClient = createAuthClient({
  plugins: [adminClient()],
  fetchOptions: {
    onSuccess(context) {
      if (typeof window === "undefined") return;
      const path = new URL(String(context.request.url), window.location.origin).pathname;
      if (/\/(?:sign-out|sign-in\/[^/]+|sign-up\/[^/]+|delete-user)$/.test(path))
        announceChatReset();
    },
  },
});

export const { useSession, signIn, signUp, signOut } = authClient;
