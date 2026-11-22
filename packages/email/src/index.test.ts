import { expect, test, vi } from "vitest";
const { deliver } = vi.hoisted(() => ({ deliver: vi.fn() }));
vi.mock("resend", () => ({
  Resend: class {
    emails = { send: deliver };
  },
}));
import { send } from "./index";

const mail = {
  from: "test@example.test",
  to: "recipient@example.test",
  subject: "Test",
  html: "<p>Test</p>",
};
test("provider rejection is a failure with no raw provider details", async () => {
  deliver.mockResolvedValue({ data: null, error: { message: "private-recipient-and-token" } });
  await expect(send(mail, "test-key")).rejects.toThrow("Email provider rejected the message");
});
test("accepted message returns its provider id", async () => {
  deliver.mockResolvedValue({ data: { id: "accepted-id" }, error: null });
  expect(await send(mail, "test-key")).toEqual({ id: "accepted-id" });
});
