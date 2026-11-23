import { beforeEach, expect, test, vi } from "vitest";
const { enqueue } = vi.hoisted(() => ({ enqueue: vi.fn() }));
vi.mock("./jobs", () => ({ enqueueMail: enqueue }));
vi.mock("./env", () => ({ getEnv: () => ({ PUBLIC_SITE_URL: "https://app.example.test" }) }));
vi.mock("@sextant/email/templates/password-reset", () => ({
  passwordResetEmail: () => ({ subject: "Reset", html: "private-token", text: "private-token" }),
}));
import { sendPasswordResetEmail, sendVerificationEmail } from "./emails";
beforeEach(() => {
  enqueue.mockReset();
});
test("reset waits for durable enqueue and retains a generic response on storage failure", async () => {
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  enqueue.mockRejectedValue(new Error("private-recipient-and-token"));
  await expect(
    sendPasswordResetEmail("private@example.test", "private-token"),
  ).resolves.toBeUndefined();
  expect(log.mock.calls).toEqual([[JSON.stringify({ event: "email_enqueue_failed" })]]);
  log.mockRestore();
});
test("verification escapes names and links in HTML before storing a job", async () => {
  await sendVerificationEmail(
    "private@example.test",
    "https://app.example.test/?a=1&b=2",
    "<img src=x>",
  );
  expect(enqueue.mock.calls[0][0].html).toContain("&lt;img src=x&gt;");
  expect(enqueue.mock.calls[0][0].html).toContain("a=1&amp;b=2");
});
