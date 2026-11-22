import { authClient } from "./auth-client";

export function requestReference(value: unknown): string | undefined {
  return typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
    ? value
    : undefined;
}

export async function startSocialSignIn(provider: "google" | "github") {
  let reference: string | undefined;
  try {
    const result = await authClient.signIn.social({
      provider,
      callbackURL: "/dashboard",
      errorCallbackURL: "/login",
      fetchOptions: {
        onResponse: ({ response }) => {
          reference = requestReference(response.headers.get("X-Request-Id"));
        },
      },
    });
    return { failed: Boolean(result.error), reference: result.error ? reference : undefined };
  } catch {
    return { failed: true, reference };
  }
}
