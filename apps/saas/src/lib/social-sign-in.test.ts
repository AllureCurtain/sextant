import { beforeEach, expect, test, vi } from "vitest";
const { social } = vi.hoisted(() => ({ social: vi.fn() }));
vi.mock("./auth-client", () => ({ authClient: { signIn: { social } } }));
import { requestReference, startSocialSignIn } from "./social-sign-in";

beforeEach(() => {
  social.mockReset();
});

test("failed OAuth initiation retains a safe response reference and discards provider errors", async () => {
  const reference = "f1663f4d-ad33-41aa-b059-03cbb4fe1bc4";
  social.mockImplementation(async (options) => {
    options.fetchOptions.onResponse({
      response: new Response(null, { headers: { "X-Request-Id": reference } }),
    });
    return { error: { message: "private-provider-payload" } };
  });
  expect(await startSocialSignIn("google")).toEqual({ failed: true, reference });
  expect(requestReference("private-token")).toBeUndefined();
});

test("network failures remain retryable for either provider", async () => {
  social.mockRejectedValue(new Error("private-provider-payload"));
  expect(await startSocialSignIn("github")).toEqual({ failed: true, reference: undefined });
});
