import { beforeEach, expect, test, vi } from "vitest";
const { runtime, pending, send, put } = vi.hoisted(() => ({
  runtime: {
    APP_ENV: "staging",
    EMAIL_PROVIDER: "test",
    PUBLIC_SITE_URL: "http://localhost:3100",
    EMAIL_TEST_RECIPIENT: "",
  },
  pending: [] as Promise<unknown>[],
  send: vi.fn(),
  put: vi.fn(),
}));
vi.mock("cloudflare:workers", () => ({
  waitUntil: (promise: Promise<unknown>) => pending.push(promise),
}));
vi.mock("./env", () => ({ getEnv: () => ({ ...runtime, BUCKET: { put } }) }));
vi.mock("@sextant/email", () => ({ send }));
vi.mock("@sextant/email/templates/password-reset", () => ({
  passwordResetEmail: () => ({ subject: "Reset", html: "private-token", text: "private-token" }),
}));
import { sendPasswordResetEmail } from "./emails";
beforeEach(() => {
  pending.length = 0;
  runtime.APP_ENV = "staging";
  runtime.EMAIL_PROVIDER = "test";
  runtime.EMAIL_TEST_RECIPIENT = "";
  send.mockReset();
  put.mockReset();
});
test("delivery failure keeps the auth response queued and logs only a fixed message", async () => {
  put.mockRejectedValue(new Error("private-recipient-and-token"));
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  expect(sendPasswordResetEmail("private@example.test", "private-token")).toBeUndefined();
  await Promise.all(pending);
  expect(log.mock.calls).toEqual([["Transactional email delivery failed"]]);
  log.mockRestore();
});
test("staging Resend refuses recipients outside the designated inbox", async () => {
  runtime.EMAIL_PROVIDER = "resend";
  runtime.EMAIL_TEST_RECIPIENT = "designated@example.test";
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  sendPasswordResetEmail("other@example.test", "private-token");
  await Promise.all(pending);
  expect(send).not.toHaveBeenCalled();
  sendPasswordResetEmail("designated@example.test", "private-token");
  await Promise.all(pending);
  expect(send).toHaveBeenCalledTimes(1);
  log.mockRestore();
});
