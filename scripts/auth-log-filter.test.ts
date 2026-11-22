import { expect, test } from "vitest";
import { authLogRecords, jsonEvents } from "./auth-log-filter.mjs";

const reference = "f1663f4d-ad33-41aa-b059-03cbb4fe1bc4";
const record = {
  component: "auth",
  event: "request",
  requestId: reference,
  environment: "staging",
  revision: "a".repeat(40),
  provider: "google",
  stage: "state",
  outcome: "failure",
  code: "state_mismatch",
  status: 302,
  token: "private-token",
};

test("log export removes request envelopes, credentials and unrecognized application messages", () => {
  const envelope = {
    event: { request: { url: "https://example.com/callback?code=private-code" } },
    exceptions: [{ message: "private-provider-payload" }],
    logs: [
      { message: [JSON.stringify(record), "private-password"] },
      { message: [JSON.stringify({ ...record, component: "other" })] },
    ],
  };
  const entries = authLogRecords(envelope, reference);
  expect(entries).toHaveLength(1);
  expect(entries[0].code).toBe("state_mismatch");
  expect(JSON.stringify(entries)).not.toContain("private-");
  expect(authLogRecords(envelope, crypto.randomUUID())).toEqual([]);
});

test("pretty-printed tail events survive arbitrary chunking, escaped quotes and braces", () => {
  const events: unknown[] = [];
  const write = jsonEvents((event: unknown) => events.push(event));
  const envelope = { logs: [{ message: [JSON.stringify(record), 'ignored } { "value"'] }] };
  const text = JSON.stringify(envelope, null, 2) + "\n" + JSON.stringify(envelope);
  for (let index = 0; index < text.length; index += 7) write(text.slice(index, index + 7));
  expect(events).toEqual([envelope, envelope]);
  expect(JSON.stringify(events.flatMap((event) => authLogRecords(event, reference)))).not.toContain(
    "private-",
  );
});
