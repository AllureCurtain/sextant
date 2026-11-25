import { expect, test, vi } from "vitest";
import { api, origin, register, sql } from "./helpers";
vi.setConfig({ testTimeout: 90000 });
const remote = process.env.SEXTANT_NEWSLETTER_TEST === "true";
const email = () => `newsletter-${crypto.randomUUID()}@example.test`;
const capture = (address: string, subscribed = true) =>
  fetch(`${origin}/api/newsletter/${subscribed ? "subscribe" : "unsubscribe"}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "CF-Connecting-IP": crypto.randomUUID() },
    body: JSON.stringify({ email: address }),
  });
async function control(email: string, values: Record<string, unknown>) {
  await fetch("http://127.0.0.1:3403/__test/control", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, ...values }),
  });
}
const inspect = (email: string) =>
  fetch(`http://127.0.0.1:3403/__test/contact?email=${encodeURIComponent(email)}`).then((r) =>
    r.json(),
  );
async function row(address: string) {
  return (await sql(`SELECT * FROM newsletter_subscriber WHERE email='${address}'`))[0];
}
async function settled(address: string, expected: string | string[], attempt = 0) {
  const states = Array.isArray(expected) ? expected : [expected];
  const deadline = Date.now() + 25000;
  let last;
  while (Date.now() < deadline) {
    const result = await row(address);
    last = result;
    if (states.includes(String(result?.sync_status)) && Number(result?.sync_attempts) >= attempt)
      return result;
    if (result?.sync_status === "failed")
      throw new Error("Newsletter failure: " + result.sync_remote_status);
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  throw new Error(
    `Newsletter did not reach ${expected}: ${last?.sync_status}/${last?.sync_remote_status}`,
  );
}
async function retry(id: string) {
  const admin = await register();
  await sql(`UPDATE "user" SET role='admin' WHERE id='${admin.userId}'`);
  return api(admin, `admin/newsletter/${id}/retry`, "POST", { confirmation: "RETRY" });
}

test("newsletter intent is normalized, idempotent and cross-origin; no inbox promise", async () => {
  const address = email();
  expect((await capture(address.toUpperCase())).ok).toBe(true);
  await settled(address, "synced");
  const before = await row(address);
  await Promise.all([capture(address), capture(address)]);
  expect((await row(address)).sync_version).toBe(before.sync_version);
  const preflight = await fetch(`${origin}/api/newsletter/subscribe`, {
    method: "OPTIONS",
    headers: {
      Origin: "https://content.example",
      "Access-Control-Request-Method": "POST",
      "Access-Control-Request-Headers": "content-type",
    },
  });
  expect(preflight.headers.get("access-control-allow-origin")).toBe("*");
  expect((await capture(address, false)).ok).toBe(true);
  await settled(address, "synced");
  expect((await row(address)).unsubscribed_at).not.toBeNull();
  if (remote) expect((await inspect(address)).contact.unsubscribed).toBe(true);
  expect((await capture(address)).ok).toBe(true);
  await settled(address, "synced");
  expect((await row(address)).unsubscribed_at).toBeNull();
});

test.skipIf(!remote)(
  "provider failure persists, duplicate requests do not reset retry budget, and guarded retry converges",
  async () => {
    const address = email();
    await control(address, { failures: 1 });
    expect((await capture(address)).status).toBe(202);
    const pending = await settled(address, "pending", 1);
    expect(pending.sync_status, String(pending.sync_remote_status)).toBe("pending");
    expect(pending.sync_attempts).toBe(1);
    await capture(address);
    expect((await row(address)).sync_attempts).toBe(1);
    const user = await register();
    expect(
      (await api(user, `admin/newsletter/${pending.id}/retry`, "POST", { confirmation: "RETRY" }))
        .status,
    ).toBe(403);
    await sql(
      `UPDATE newsletter_subscriber SET sync_status='failed',sync_available_at=0 WHERE id='${pending.id}'`,
    );
    expect((await retry(String(pending.id))).status).toBe(202);
    await settled(address, "synced");
    expect((await inspect(address)).contact.unsubscribed).toBe(false);
  },
);

test.skipIf(!remote)(
  "unsubscribe arriving during a subscribe lease is serialized and remains the desired state",
  async () => {
    const address = email();
    await control(address, { paused: true });
    await capture(address);
    const processing = await settled(address, "processing");
    expect((await capture(address, false)).status).toBe(202);
    const held = await row(address);
    expect(held.sync_status).toBe("processing");
    expect(held.sync_lease).toBe(processing.sync_lease);
    expect(held.sync_version).toBe(Number(processing.sync_version) + 1);
    await control(address, { paused: false });
    // The queued newer intent may settle before the database poll can observe pending.
    await settled(address, ["pending", "synced"]);
    expect((await row(address)).unsubscribed_at).not.toBeNull();
    await capture(address, false);
    await settled(address, "synced");
    expect((await inspect(address)).contact.unsubscribed).toBe(true);
    expect((await row(address)).sync_version).toBe(Number(processing.sync_version) + 1);
  },
);

test.skipIf(!remote)(
  "bounded retries stop at six attempts and config drift is not silently migrated",
  async () => {
    const address = email();
    await control(address, { failures: 6 });
    await capture(address);
    for (let i = 1; i <= 6; i++) {
      await settled(address, i === 6 ? "failed" : "pending", i);
      if (i < 6) {
        await sql(`UPDATE newsletter_subscriber SET sync_available_at=0 WHERE email='${address}'`);
        await capture(address);
      }
    }
    const failed = await settled(address, "failed");
    expect(failed.sync_attempts).toBe(6);
    expect((await capture(address)).status).toBe(503);
    expect((await inspect(address)).calls).toBe(6);
    await sql(
      `UPDATE newsletter_subscriber SET sync_target='different-destination' WHERE id='${failed.id}'`,
    );
    expect((await retry(String(failed.id))).status).toBe(409);
  },
);

test.skipIf(!remote)(
  "interrupted requests preserve newer intent but require operator reconciliation",
  async () => {
    const address = email();
    await control(address, { disconnect: true });
    await capture(address);
    const failed = await settled(address, "failed");
    expect(failed.sync_remote_status).toBe("network_interrupted");
    expect((await capture(address, false)).status).toBe(503);
    const latest = await row(address);
    expect(latest.sync_status).toBe("failed");
    expect(latest.unsubscribed_at).not.toBeNull();
    expect((await inspect(address)).calls).toBe(1);
    const admin = await register();
    await sql(`UPDATE "user" SET role='admin' WHERE id='${admin.userId}'`);
    expect(
      (
        await api(
          admin,
          `admin/newsletter/${failed.id}/retry`,
          "POST",
          { confirmation: "RETRY" },
          { Origin: "https://foreign.example" },
        )
      ).status,
    ).toBe(403);
    expect(
      (await api(admin, `admin/newsletter/${failed.id}/retry`, "POST", { confirmation: "RETRY" }))
        .status,
    ).toBe(202);
    await settled(address, "synced");
    expect((await inspect(address)).contact).toBeNull();
  },
);

test.skipIf(!remote)(
  "expired leases stop for reconciliation and scheduled recovery publishes unpublished work",
  async () => {
    const address = email();
    await capture(address);
    const saved = await settled(address, "synced");
    await sql(
      `UPDATE newsletter_subscriber SET sync_status='processing', sync_lease='expired-fixture', sync_lease_until=1 WHERE id='${saved.id}'`,
    );
    const scheduled = () =>
      fetch(`${origin}/cdn-cgi/handler/scheduled?cron=${encodeURIComponent("*/5 * * * *")}`);
    expect((await scheduled()).ok).toBe(true);
    const failed = await settled(address, "failed");
    expect(failed.sync_remote_status).toBe("interrupted");
    expect((await capture(address, false)).status).toBe(503);
    expect((await row(address)).sync_status).toBe("failed");
    // Simulate a persisted desired state whose queue publication was lost.
    await sql(
      `UPDATE newsletter_subscriber SET sync_status='pending',sync_attempts=0,sync_available_at=0 WHERE id='${saved.id}'`,
    );
    expect((await scheduled()).ok).toBe(true);
    await settled(address, "synced");
    expect((await inspect(address)).contact.unsubscribed).toBe(true);
  },
);
