import { expect, test } from "@playwright/test";
import { sql, checkout, provider, register } from "../integration/helpers";
import { waitForSignupForm } from "./helpers/signup-navigation";

test("administrator search, pagination, details, confirmation and recoverable errors", async ({
  page,
  request,
}) => {
  test.setTimeout(60_000);
  await page.context().setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });
  const email = `admin-browser-${crypto.randomUUID()}@example.test`;
  await page.goto("/signup");
  await waitForSignupForm(page);
  await page.getByLabel("Name", { exact: true }).fill("Admin Browser");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill("Browser-acceptance-7381!");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
  const session = await (await page.request.get("/api/session")).json();
  await sql(`UPDATE "user" SET role='admin' WHERE id='${session.user.id}'`);
  const prefix = `admin-fixture-${crypto.randomUUID()}`;
  for (let i = 0; i < 12; i++) {
    const response = await request.post(
      `${process.env.SAAS_SITE_URL ?? "http://localhost:3100"}/api/auth/sign-up/email`,
      {
        headers: {
          Origin: process.env.SAAS_SITE_URL ?? "http://localhost:3100",
          "CF-Connecting-IP": crypto.randomUUID(),
        },
        data: {
          name: `Fixture ${String(i).padStart(2, "0")}`,
          email: `${prefix}-${i}@example.test`,
          password: "Browser-acceptance-7381!",
        },
      },
    );
    expect(response.ok()).toBe(true);
  }
  await page.goto("/admin");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Operations");
  await page.goto("/admin/users");
  await page.getByLabel("Search accounts", { exact: true }).fill(prefix);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  const rows = page.getByRole("table", { name: "Accounts", exact: true }).locator("tbody tr");
  await expect(rows).toHaveCount(10);
  await page.getByRole("button", { name: "Next", exact: true }).click();
  await expect(rows).toHaveCount(2);
  await expect(page.getByRole("button", { name: "Next", exact: true })).toBeDisabled();
  await expect(page.getByText("Page 2", { exact: true }).first()).toBeVisible();
  await page.getByRole("button", { name: "Previous", exact: true }).click();
  await expect(rows).toHaveCount(10);
  await page.getByLabel("Role", { exact: true }).selectOption("admin");
  await expect(page.getByText("No accounts match these filters.")).toBeVisible();
  await page.getByLabel("Role", { exact: true }).selectOption("all");
  await expect(rows).toHaveCount(10);
  await rows.first().getByRole("button", { name: "View", exact: true }).click();
  const detail = page.getByLabel("Account details", { exact: true });
  await expect(detail.getByText("Unverified", { exact: true })).toBeVisible();
  await expect(detail.getByRole("button", { name: "Apply action", exact: true })).toBeDisabled();
  await detail.getByLabel("Account action", { exact: true }).selectOption("ban");
  await detail.getByLabel("Ban reason", { exact: true }).fill("Browser acceptance fixture");
  await detail.getByRole("checkbox").check();
  await detail.getByRole("button", { name: "Apply action", exact: true }).click();
  await expect(detail.getByRole("status")).toHaveText(
    "Account updated. Existing sessions were revoked.",
  );
  await expect(detail.getByText("user / Banned", { exact: true })).toBeVisible();
  await page.screenshot({
    path: `${process.env.SEXTANT_TEST_RUN}/admin-management.png`,
    fullPage: true,
  });
  await detail.getByLabel("Account action", { exact: true }).selectOption("unban");
  await detail.getByRole("checkbox").check();
  await detail.getByRole("button", { name: "Apply action", exact: true }).click();
  await expect(detail.getByText("user / Active", { exact: true })).toBeVisible();
  await detail.getByRole("button", { name: "Close details", exact: true }).click();
  await page.route(
    "**/api/admin/users?**",
    (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({ error: "Temporary fixture outage" }),
      }),
    { times: 1 },
  );
  await page.getByLabel("Status", { exact: true }).selectOption("active");
  await expect(page.getByRole("alert")).toContainText("Temporary fixture outage");
  await page.getByRole("button", { name: "Retry search", exact: true }).click();
  await expect(rows).toHaveCount(10);
  await page.getByLabel("Search accounts", { exact: true }).fill(`missing-${crypto.randomUUID()}`);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByText("No accounts match these filters.")).toBeVisible();
});

test("an administrator reconciles an alert before explicitly replaying it", async ({ page }) => {
  test.setTimeout(60000);
  const origin = process.env.SAAS_SITE_URL ?? "http://localhost:3100";
  await page.context().setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });
  await page.goto("/signup");
  await waitForSignupForm(page);
  await page.getByLabel("Name", { exact: true }).fill("Alert Operator");
  await page
    .getByLabel("Email", { exact: true })
    .fill(`alerts-${crypto.randomUUID()}@example.test`);
  await page.getByLabel("Password", { exact: true }).fill("Browser-acceptance-7381!");
  await page.getByRole("button", { name: "Create account", exact: true }).click();
  await page.waitForURL(/\/dashboard/);
  const session = await (await page.request.get("/api/session")).json();
  const account = {
    userId: session.user.id as string,
    headers: {
      Cookie: (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join("; "),
      Origin: origin,
      "Content-Type": "application/json",
      "CF-Connecting-IP": crypto.randomUUID(),
    },
  };
  await sql(`UPDATE "user" SET role='admin' WHERE id='${account.userId}'`);
  const order = await checkout(account);
  const payment = await provider(`complete/${order.sessionId}`, { deliver: false });
  await fetch("http://127.0.0.1:3404/control", {
    method: "POST",
    body: JSON.stringify({ mode: "ambiguous", reference: payment.paymentIntentId }),
  });
  try {
    await provider(`complete/${order.sessionId}`, {});
    await expect
      .poll(
        async () =>
          (
            await sql(
              `SELECT a.status FROM payment_alert a JOIN settled_payment p ON p.id=a.id WHERE p.order_id='${order.orderId}'`,
            )
          )[0]?.status,
        { timeout: 20000 },
      )
      .toBe("failed");
  } finally {
    await fetch("http://127.0.0.1:3404/control", {
      method: "POST",
      body: JSON.stringify({ mode: "success" }),
    });
  }
  await page.goto("/admin");
  await expect(
    page.getByLabel("Operational attention").getByRole("link", { name: /Payment alerts/ }),
  ).toBeVisible();
  await page.goto("/admin/billing/alerts");
  const retry = page.getByRole("button", { name: "Retry alert", exact: true });
  await expect(retry).toBeDisabled();
  await page
    .getByRole("checkbox", {
      name: "I checked the channel. Retrying may send a duplicate message.",
    })
    .check();
  await expect(retry).toBeEnabled();
  await page.route(
    "**/api/admin/payment-alerts/retry",
    (route) => route.fulfill({ status: 503, body: "{}" }),
    { times: 1 },
  );
  await retry.click();
  await expect(page.getByRole("alert")).toContainText("Retry unavailable");
  await retry.click();
  await expect(page.getByText("No failed payment alerts.")).toBeVisible();
  await page.reload();
  await expect(page.getByText("No failed payment alerts.")).toBeVisible();
  await expect
    .poll(
      async () =>
        (
          await sql(
            `SELECT a.status FROM payment_alert a JOIN settled_payment p ON p.id=a.id WHERE p.order_id='${order.orderId}'`,
          )
        )[0]?.status,
      { timeout: 20000 },
    )
    .toBe("sent");
  await page.screenshot({
    path: `${process.env.SEXTANT_TEST_RUN}/payment-alerts-admin.png`,
    fullPage: true,
  });
});

test("keyboard navigation, settlement drill-down and read-only keys in both themes", async ({
  page,
}) => {
  test.setTimeout(60000);
  await page.context().setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });
  const origin = process.env.SAAS_SITE_URL ?? "http://localhost:3100";
  const email = `investigate-${crypto.randomUUID()}@example.test`;
  const headers = {
    Origin: origin,
    "Content-Type": "application/json",
    "CF-Connecting-IP": crypto.randomUUID(),
  };
  const signup = await page.request.post("/api/auth/sign-up/email", {
    headers,
    data: { name: "Support operator", email, password: "Browser-acceptance-7381!" },
  });
  expect(signup.ok()).toBe(true);
  const account = {
    userId: (await signup.json()).user.id,
    headers: {
      ...headers,
      Cookie: (await page.context().cookies()).map((c) => `${c.name}=${c.value}`).join("; "),
    },
  };
  await sql(`UPDATE "user" SET role='admin' WHERE id='${account.userId}'`);
  const order = await checkout(account);
  await provider(`complete/${order.sessionId}`, {});
  await page.goto("/admin/users");
  await page.getByLabel("Search accounts").fill(email);
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await page
    .getByRole("row")
    .filter({ hasText: email })
    .getByRole("link", { name: "Orders" })
    .click();
  await expect(page.getByRole("table", { name: "Orders" })).toContainText("granted");
  await page.getByRole("button", { name: "Inspect" }).click();
  await expect(page.getByRole("dialog")).toContainText(order.orderId);
  await page.getByRole("link", { name: "View order ledger" }).click();
  await expect(page.getByRole("table", { name: "Credit ledger" })).toContainText("purchase");
  await page.keyboard.press("Control+k");
  await page.getByLabel("Find a section").fill("Agent keys");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Agent keys");
  await page.getByRole("button", { name: "Create key", exact: true }).click();
  const keyDialog = page.getByRole("dialog");
  await expect(keyDialog).toBeVisible();
  await keyDialog.getByLabel("Key name").fill("Test reader");
  await keyDialog.getByRole("checkbox", { name: "Orders" }).check();
  await keyDialog.getByRole("button", { name: "Issue key", exact: true }).click();
  const keyReveal = page.getByTestId("admin-key-reveal");
  await expect(keyReveal).toBeVisible();
  await expect(keyReveal.locator("code").first()).toContainText("sk_admin_");
  await keyReveal.getByRole("button", { name: "Dismiss", exact: true }).click();
  await expect(keyReveal).toBeHidden();
  await page
    .getByRole("table", { name: "Admin keys" })
    .locator("tbody tr", { hasText: "Test reader" })
    .getByRole("button", { name: "Revoke", exact: true })
    .click();
  const revokeDialog = page.getByRole("alertdialog");
  await expect(revokeDialog).toBeVisible();
  await revokeDialog.getByRole("button", { name: "Revoke key", exact: true }).click();
  await expect(page.getByText("Revoked", { exact: true })).toBeVisible();
  for (const theme of ["light", "dark"]) {
    await page.evaluate((mode) => localStorage.setItem("sextant-theme", mode), theme);
    await page.setViewportSize(
      theme === "dark" ? { width: 390, height: 844 } : { width: 1366, height: 840 },
    );
    await page.goto("/admin");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Operations");
    await expect(page.getByText("Contracted List MRR", { exact: true })).toBeVisible();
    await expect(page.getByLabel("Operational attention")).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(
      theme === "dark",
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: `${process.env.SEXTANT_TEST_RUN}/overview-${theme}.png` });
    await page.goto(`/admin?view=orders&q=${order.orderId}`);
    await expect(page.getByRole("table", { name: "Orders" })).toContainText("granted");
    if (theme === "light") {
      await page.goto("/admin?view=approvals");
      await expect(page).toHaveURL(/\/admin\/security\/approvals/);
      await page.goto("/admin?view=settings");
      await expect(page).toHaveURL(/\/admin\/settings/);
      await page.goto("/admin?view=redemptions");
      await expect(page).toHaveURL(/\/admin\/credits\/redemptions/);
      await page.goto(`/admin?view=orders&q=${order.orderId}`);
      await expect(page.getByRole("table", { name: "Orders" })).toContainText("granted");
    }
    expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(
      theme === "dark",
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    await page.screenshot({ path: `${process.env.SEXTANT_TEST_RUN}/orders-${theme}.png` });
  }
});

test("L3 agent approval workflow, audit diff inspection, and dynamic settings persistence", async ({
  page,
  request,
}) => {
  test.setTimeout(60_000);
  const origin = process.env.SAAS_SITE_URL ?? "http://localhost:3100";
  const artifactDir = process.env.SEXTANT_TEST_RUN ?? "test-results";
  await page.context().setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });

  // 1. Register an admin operator and a separate target member (10 initial credits).
  const adminEmail = `governance-admin-${crypto.randomUUID()}@example.test`;
  const adminSignup = await page.request.post("/api/auth/sign-up/email", {
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "CF-Connecting-IP": crypto.randomUUID(),
    },
    data: { name: "Governance Admin", email: adminEmail, password: "Browser-acceptance-7381!" },
  });
  expect(adminSignup.ok()).toBe(true);
  const adminId = (await adminSignup.json()).user.id as string;
  await sql(`UPDATE "user" SET role='admin' WHERE id='${adminId}'`);

  const target = await register();
  const initialEntitlement = await sql(
    `SELECT credits FROM entitlement WHERE user_id='${target.userId}'`,
  );
  expect(Number(initialEntitlement[0]?.credits)).toBe(10);

  // 2. Issue an L3-scoped agent key via /admin/security/keys.
  await page.goto("/admin/security/keys");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Agent keys");
  await page.getByRole("button", { name: "Create key", exact: true }).click();
  const createKeyDialog = page.getByRole("dialog");
  await expect(createKeyDialog).toBeVisible();
  await createKeyDialog.getByLabel("Key name").fill("Credit Ops Agent");
  await createKeyDialog.getByRole("checkbox", { name: "Adjust credits (L3)" }).check();
  await createKeyDialog.getByRole("button", { name: "Issue key", exact: true }).click();

  const keyReveal = page.getByTestId("admin-key-reveal");
  await expect(keyReveal).toBeVisible();
  const secret = (await keyReveal.locator("code").first().innerText()).trim();
  expect(secret).toMatch(/^sk_admin_/);
  await keyReveal.getByRole("button", { name: "Dismiss", exact: true }).click();
  await expect(keyReveal).toBeHidden();

  // 3. Submit an L3 credit adjustment using the agent key -> 202 pending_approval.
  const adjustRes = await request.post("/api/admin/credits/adjust", {
    headers: {
      Authorization: `Bearer ${secret}`,
      "Idempotency-Key": crypto.randomUUID(),
      "CF-Connecting-IP": crypto.randomUUID(),
    },
    data: {
      userId: target.userId,
      delta: 40,
      reason: "E2E L3 credit grant",
    },
  });
  expect(adjustRes.status()).toBe(202);
  const adjustBody = (await adjustRes.json()) as { status: string; approvalId: string };
  expect(adjustBody.status).toBe("pending_approval");
  expect(adjustBody.approvalId).toBeTruthy();

  // 4. Follow the Overview "Pending approvals" badge to /admin/security/approvals and approve it.
  await page.goto("/admin");
  const pendingLink = page
    .getByLabel("Operational attention")
    .getByRole("link", { name: /Pending approvals/ });
  await expect(pendingLink).toBeVisible();
  await expect(pendingLink).toContainText(/[1-9]\d*/);
  await pendingLink.click();
  await page.waitForURL(/\/admin\/security\/approvals/);

  await expect(page.getByRole("heading", { level: 1 })).toContainText("Approvals");
  await expect(page.getByRole("group", { name: "Filter by status" })).toBeVisible();
  const approvalRow = page
    .getByRole("table", { name: "Approval requests" })
    .locator("tbody tr")
    .filter({ hasText: /credits\.adjust|E2E L3 credit grant/ })
    .first();
  await expect(approvalRow).toBeVisible();
  await approvalRow.getByRole("button", { name: "Inspect", exact: true }).click();

  const approvalSheet = page.getByLabel("Approval details");
  await expect(approvalSheet).toBeVisible();
  const payloadWell = approvalSheet.getByTestId("approval-payload");
  await expect(payloadWell).toContainText(target.userId);
  await expect(payloadWell).toContainText("40");
  await approvalSheet.getByLabel("Review note").fill("Verified in E2E");
  await approvalSheet.getByRole("button", { name: "Approve & execute", exact: true }).click();

  await expect
    .poll(
      async () =>
        Number(
          (await sql(`SELECT credits FROM entitlement WHERE user_id='${target.userId}'`))[0]
            ?.credits,
        ),
      { timeout: 15_000 },
    )
    .toBe(50);

  // 5. Inspect the credits.adjust audit log entry and verify Before/After state diff well.
  await page.goto("/admin/security/audit");
  const auditTable = page.getByRole("table", { name: "Audit log" });
  const auditRow = auditTable.locator("tbody tr", { hasText: "credits.adjust" }).first();
  await expect(auditRow).toBeVisible();
  await auditRow.getByRole("button", { name: "Inspect", exact: true }).click();

  const auditSheet = page.getByLabel("Record details");
  await expect(auditSheet).toBeVisible();
  const diffWell = auditSheet.getByTestId("audit-diff-well");
  await expect(diffWell).toBeVisible();
  await expect(diffWell).toContainText("Before state");
  await expect(diffWell).toContainText("After state");

  // 6. Update allowlisted dynamic settings and verify persistence + version increment.
  await page.goto("/admin/settings");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("System settings");
  await expect(page.getByText(/Deployment capabilities/i).first()).toBeVisible();
  await page.getByLabel("Enable announcement banner").check();
  await page.getByLabel("Banner text").fill("Scheduled maintenance window Sunday 02:00 UTC");
  await page.getByLabel("Change reason").fill("E2E settings persistence check");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();

  await expect(page.getByText("v1", { exact: true }).first()).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Banner text")).toHaveValue(
    "Scheduled maintenance window Sunday 02:00 UTC",
  );
  await expect(page.getByText("v1", { exact: true }).first()).toBeVisible();

  // 7. Responsive zero-overflow checks in light (1366px) and dark (390px) themes.
  for (const theme of ["light", "dark"] as const) {
    await page.evaluate((mode) => localStorage.setItem("sextant-theme", mode), theme);
    await page.setViewportSize(
      theme === "dark" ? { width: 390, height: 844 } : { width: 1366, height: 840 },
    );

    await page.goto("/admin/security/approvals");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Approvals");
    await expect(
      page.getByRole("table", { name: "Approval requests" }).getByText("credits.adjust").first(),
    ).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(
      theme === "dark",
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    if (theme === "light") {
      await page.screenshot({ path: `${artifactDir}/approvals-light.png` });
    }

    await page.goto("/admin/settings");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("System settings");
    expect(await page.evaluate(() => document.documentElement.classList.contains("dark"))).toBe(
      theme === "dark",
    );
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(
      true,
    );
    if (theme === "dark") {
      await page.screenshot({ path: `${artifactDir}/settings-dark.png` });
    }
  }
});

test("admin credit adjust dialog preview/apply and L3 approval rejection with 409 conflict", async ({
  page,
  request,
}) => {
  test.setTimeout(60_000);
  const origin = process.env.SAAS_SITE_URL ?? "http://localhost:3100";
  await page.context().setExtraHTTPHeaders({ "CF-Connecting-IP": crypto.randomUUID() });

  // 1. Register an admin operator and a separate target member (10 initial credits).
  const adminEmail = `governance-reject-admin-${crypto.randomUUID()}@example.test`;
  const adminSignup = await page.request.post("/api/auth/sign-up/email", {
    headers: {
      Origin: origin,
      "Content-Type": "application/json",
      "CF-Connecting-IP": crypto.randomUUID(),
    },
    data: {
      name: "Governance Credit Admin",
      email: adminEmail,
      password: "Browser-acceptance-7381!",
    },
  });
  expect(adminSignup.ok()).toBe(true);
  const adminId = (await adminSignup.json()).user.id as string;
  await sql(`UPDATE "user" SET role='admin' WHERE id='${adminId}'`);

  const target = await register();
  const targetUserRows = await sql(`SELECT email FROM "user" WHERE id='${target.userId}'`);
  const targetEmail = String(targetUserRows[0]?.email ?? "");
  expect(targetEmail).toContain("@example.test");
  const initialEntitlement = await sql(
    `SELECT credits FROM entitlement WHERE user_id='${target.userId}'`,
  );
  expect(Number(initialEntitlement[0]?.credits)).toBe(10);

  // 2. CreditAdjustDialog UI flow: dry-run preview, API / CLI / MCP code well, and live apply.
  await page.goto("/admin/users");
  await page.getByLabel("Search accounts", { exact: true }).fill(targetEmail);
  await page.getByRole("button", { name: "Search", exact: true }).click();

  const targetRow = page
    .getByRole("table", { name: "Accounts", exact: true })
    .locator("tbody tr", { hasText: targetEmail })
    .first();
  await expect(targetRow).toBeVisible();
  await targetRow.getByRole("button", { name: "View", exact: true }).click();

  const detail = page.getByLabel("Account details", { exact: true });
  await expect(detail).toBeVisible();
  await detail.getByRole("tab", { name: /Credits/i }).click();
  await detail.getByRole("button", { name: "Adjust credits", exact: true }).click();

  const adjustDialog = page.getByRole("dialog", { name: "Adjust credits" });
  await expect(adjustDialog).toBeVisible();
  await expect(adjustDialog.getByLabel("Target User ID")).toHaveValue(target.userId);
  await adjustDialog.getByLabel("Delta (integer units)").fill("25");
  await adjustDialog.getByLabel("Reason").fill("E2E direct credit adjustment");

  await adjustDialog.getByRole("button", { name: "Preview (dry run)", exact: true }).click();
  const previewStatus = adjustDialog.getByRole("status");
  await expect(previewStatus).toContainText("Account found");
  await expect(previewStatus).toContainText("10 cr");
  await expect(previewStatus).toContainText("35 cr");

  await adjustDialog.getByRole("button", { name: "API / CLI / MCP", exact: true }).click();
  await expect(adjustDialog).toContainText("/api/admin/credits/adjust");

  await adjustDialog.getByRole("button", { name: "Apply adjustment", exact: true }).click();
  await expect(adjustDialog).toBeHidden();

  await expect
    .poll(
      async () =>
        Number(
          (await sql(`SELECT credits FROM entitlement WHERE user_id='${target.userId}'`))[0]
            ?.credits,
        ),
      { timeout: 15_000 },
    )
    .toBe(35);

  // Reopen account inspector and verify inline Orders and API Keys tabs render without errors.
  if (await detail.isVisible()) {
    await detail.getByRole("button", { name: "Close details", exact: true }).click();
    await expect(detail).toBeHidden();
  }
  await targetRow.getByRole("button", { name: "View", exact: true }).click();
  await expect(detail).toBeVisible();
  await detail.getByRole("tab", { name: /^Orders$/i }).click();
  await expect(detail.getByText("No orders found for this account.")).toBeVisible();
  await expect(detail.getByRole("alert")).toHaveCount(0);
  await detail.getByRole("tab", { name: /^API Keys$/i }).click();
  await expect(detail.getByText("No API keys found for this account.")).toBeVisible();
  await expect(detail.getByRole("alert")).toHaveCount(0);
  await detail.getByRole("button", { name: "Close details", exact: true }).click();

  // 3. Issue an L3-scoped agent key and submit a pending credit adjustment for rejection.
  await page.goto("/admin/security/keys");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Agent keys");
  await page.getByRole("button", { name: "Create key", exact: true }).click();
  const createKeyDialog = page.getByRole("dialog");
  await expect(createKeyDialog).toBeVisible();
  await createKeyDialog.getByLabel("Key name").fill("Credit Reject Ops Agent");
  await createKeyDialog.getByRole("checkbox", { name: "Adjust credits (L3)" }).check();
  await createKeyDialog.getByRole("button", { name: "Issue key", exact: true }).click();

  const keyReveal = page.getByTestId("admin-key-reveal");
  await expect(keyReveal).toBeVisible();
  const secret = (await keyReveal.locator("code").first().innerText()).trim();
  expect(secret).toMatch(/^sk_admin_/);
  await keyReveal.getByRole("button", { name: "Dismiss", exact: true }).click();
  await expect(keyReveal).toBeHidden();

  const adjustRes = await request.post("/api/admin/credits/adjust", {
    headers: {
      Authorization: `Bearer ${secret}`,
      "Idempotency-Key": crypto.randomUUID(),
      "CF-Connecting-IP": crypto.randomUUID(),
    },
    data: {
      userId: target.userId,
      delta: 50,
      reason: "E2E L3 rejection test",
    },
  });
  expect(adjustRes.status()).toBe(202);
  const adjustBody = (await adjustRes.json()) as { status: string; approvalId: string };
  expect(adjustBody.status).toBe("pending_approval");
  expect(adjustBody.approvalId).toBeTruthy();

  // 4. Reject the queued approval via /admin/security/approvals and verify balance stays 35.
  await page.goto("/admin/security/approvals");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Approvals");
  const approvalRow = page
    .getByRole("table", { name: "Approval requests" })
    .locator("tbody tr")
    .filter({ hasText: "E2E L3 rejection test" })
    .first();
  await expect(approvalRow).toBeVisible();
  await approvalRow.getByRole("button", { name: "Inspect", exact: true }).click();

  const approvalSheet = page.getByLabel("Approval details");
  await expect(approvalSheet).toBeVisible();
  await approvalSheet.getByLabel("Review note").fill("Rejected during E2E verification");
  await approvalSheet.getByRole("button", { name: "Reject", exact: true }).click();

  await expect
    .poll(
      async () =>
        (await sql(`SELECT status FROM admin_approval WHERE id='${adjustBody.approvalId}'`))[0]
          ?.status,
      { timeout: 15_000 },
    )
    .toBe("rejected");

  const postRejectEntitlement = await sql(
    `SELECT credits FROM entitlement WHERE user_id='${target.userId}'`,
  );
  expect(Number(postRejectEntitlement[0]?.credits)).toBe(35);

  // 5. Verify stale approval attempt on the already-rejected record returns HTTP 409.
  const staleApproveRes = await page.request.post(
    `/api/admin/approvals/${encodeURIComponent(adjustBody.approvalId)}/approve`,
    {
      headers: {
        Origin: origin,
        "Content-Type": "application/json",
        "CF-Connecting-IP": crypto.randomUUID(),
      },
      data: { note: "Stale approval attempt" },
    },
  );
  expect(staleApproveRes.status()).toBe(409);
});
