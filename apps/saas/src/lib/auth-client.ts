import { announceChatReset } from "./chat-widget";
import { createAuthClient } from "better-auth/react";
import { adminClient, magicLinkClient } from "better-auth/client/plugins";

/**
 * Client-side auth. The base URL is same-origin, so no config needed in dev.
 * `adminClient` supplies plugin types; `magicLinkClient` provides passwordless email sign-in.
 */
export const authClient = createAuthClient({
  plugins: [adminClient(), magicLinkClient()],
  fetchOptions: {
    onSuccess(context) {
      if (typeof window === "undefined") return;
      const path = new URL(String(context.request.url), window.location.origin).pathname;
      if (/\/(?:sign-out|sign-in\/[^/]+|sign-up\/[^/]+|magic-link\/verify|delete-user)$/.test(path))
        announceChatReset();
    },
  },
});

export const { useSession, signIn, signUp, signOut } = authClient;
