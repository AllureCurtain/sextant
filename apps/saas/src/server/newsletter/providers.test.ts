import { expect, test } from "vitest";
import { newsletterConfig, synchronizeNewsletter } from "./providers";

const response = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
test("missing/unknown providers fail closed and remote credentials pin the destination", async () => {
  expect((await newsletterConfig({})).provider).toBe("local");
  for (const env of [
    { NEWSLETTER_PROVIDER: "resend" },
    { NEWSLETTER_PROVIDER: "beehiiv" },
    { NEWSLETTER_PROVIDER: "mailcheap" },
  ])
    await expect(newsletterConfig(env)).rejects.toThrow("unavailable");
  const first = await newsletterConfig({
    NEWSLETTER_PROVIDER: "resend",
    NEWSLETTER_RESEND_API_KEY: "one",
  });
  const second = await newsletterConfig({
    NEWSLETTER_PROVIDER: "resend",
    NEWSLETTER_RESEND_API_KEY: "two",
  });
  expect(first.target).not.toBe(second.target);
  expect(first.target).not.toContain("one");
});
test("Resend updates existing contacts and creates only a missing subscription; unsubscribe never sends email", async () => {
  const config = await newsletterConfig({
    NEWSLETTER_PROVIDER: "resend",
    NEWSLETTER_RESEND_API_KEY: "fixture",
  });
  const calls: { url: string; method: string; body: unknown }[] = [];
  const fetcher: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    const body = typeof init?.body === "string" ? JSON.parse(init.body) : null;
    calls.push({ url, method: init!.method!, body });
    return calls.length === 1 ? response({}, 404) : response({ id: "fixture" });
  };
  expect(await synchronizeNewsletter(config, "person+fixture@example.test", true, fetcher)).toBe(
    "active",
  );
  expect(calls.map((c) => c.method)).toEqual(["PATCH", "POST"]);
  expect(calls[0].url).toContain("person%2Bfixture%40example.test");
  expect(calls[1].body).toEqual({ email: "person+fixture@example.test", unsubscribed: false });
  calls.length = 0;
  expect(await synchronizeNewsletter(config, "missing@example.test", false, fetcher)).toBe(
    "unsubscribed",
  );
  expect(calls).toHaveLength(1);
  expect(calls[0].body).toEqual({ unsubscribed: true });
});
test("Beehiiv uses explicit reactivation and remote unsubscribe, preserving provider confirmation state", async () => {
  const config = await newsletterConfig({
    NEWSLETTER_PROVIDER: "beehiiv",
    BEEHIIV_API_KEY: "fixture",
    BEEHIIV_PUBLICATION_ID: "pub_00000000-0000-0000-0000-000000000000",
  });
  const calls: { url: string; method: string; body: unknown }[] = [];
  const id = "sub_00000000-0000-0000-0000-000000000000";
  const fetcher: typeof fetch = async (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    calls.push({
      url,
      method: init!.method!,
      body: typeof init?.body === "string" ? JSON.parse(init.body) : null,
    });
    return response({
      data: {
        id,
        status:
          init?.method === "POST" ? "pending" : init?.method === "PUT" ? "inactive" : "active",
      },
    });
  };
  expect(await synchronizeNewsletter(config, "fixture@example.test", true, fetcher)).toBe(
    "pending",
  );
  expect(calls[0].body).toEqual({
    email: "fixture@example.test",
    reactivate_existing: true,
    send_welcome_email: false,
  });
  expect(await synchronizeNewsletter(config, "fixture@example.test", false, fetcher)).toBe(
    "unsubscribed",
  );
  expect(calls[1].url).toContain("/by_email/fixture%40example.test");
  expect(calls[2].body).toEqual({ unsubscribe: true });
});
test("provider errors and malformed replies stay private", async () => {
  const config = await newsletterConfig({
    NEWSLETTER_PROVIDER: "resend",
    NEWSLETTER_RESEND_API_KEY: "fixture",
  });
  for (const status of [401, 429, 503])
    await expect(
      synchronizeNewsletter(config, "private@example.test", true, async () =>
        response({ secret: "private provider payload" }, status),
      ),
    ).rejects.toThrow("Newsletter synchronization unavailable");
  await expect(
    synchronizeNewsletter(config, "private@example.test", true, async () => response({})),
  ).rejects.toThrow("unavailable");
});
