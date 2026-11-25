import { siteConfig } from "../../packages/site-config/src/index";
import { expect, test } from "vitest";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { signup, mailbox, origin } from "../auth/helpers";
import { api, register } from "./helpers";

test("actual Worker queue delivers an outbox job and scheduled maintenance runs", async () => {
  const account = await signup();
  const mail = await mailbox(account.email, `Welcome to ${siteConfig.brand.name}`);
  expect(mail.to).toBe(account.email);
  const directory = resolve(process.env.SEXTANT_TEST_RUN!, "state/v3/r2");
  const snapshots = () =>
    readdirSync(directory, { recursive: true }).flatMap((path) => {
      if (typeof path !== "string" || !path.split(/[\\/]/).includes("blobs")) return [];
      try {
        return [JSON.parse(readFileSync(resolve(directory, path), "utf8"))];
      } catch {
        return [];
      }
    });
  expect(mail.jobId).toBeTruthy();
  await expect
    .poll(() =>
      snapshots().some((row) => row.id === mail.jobId && row.status === "sent" && !row.mail),
    )
    .toBe(true);
  const scheduled = await fetch(
    `${origin}/cdn-cgi/handler/scheduled?cron=${encodeURIComponent("*/5 * * * *")}`,
  );
  expect(scheduled.status).toBe(200);
  const other = await register();
  expect((await api(other, `admin/jobs/${mail.jobId}/retry`, "POST", {})).status).toBe(403);
});
