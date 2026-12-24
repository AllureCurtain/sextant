import { expect, test } from "@playwright/test";

test("self-hosted /docs/api loads live OpenAPI spec with zero external CDNs, filters endpoints, switches code tabs, and runs Try-It", async ({
  page,
}) => {
  const externalRequests: string[] = [];
  page.on("request", (req) => {
    const url = new URL(req.url());
    const isLocal =
      url.hostname === "localhost" || url.hostname === "127.0.0.1" || url.hostname === "::1";
    if (!isLocal && (url.protocol === "http:" || url.protocol === "https:")) {
      externalRequests.push(req.url());
    }
  });

  const specResponse = page.waitForResponse(
    (res) => res.url().endsWith("/api/openapi.json") && res.request().method() === "GET",
  );
  await page.goto("/docs/api");
  expect((await specResponse).status()).toBe(200);

  await expect(page.getByRole("heading", { level: 1 })).toContainText("API Reference");
  await expect(page.getByText("OpenAPI 3.1.0", { exact: true })).toBeVisible();

  // Filter by text and HTTP method to isolate GET /api/health.
  await page.getByLabel("Filter API endpoints").fill("/api/health");
  await page.getByRole("button", { name: "GET", exact: true }).click();

  const healthButton = page.locator("article button", { hasText: "/api/health" }).first();
  await expect(healthButton).toBeVisible();
  await healthButton.click();
  await expect(healthButton).toHaveAttribute("aria-expanded", "true");

  // Switch across all 4 code-well tabs inside the expanded card.
  const card = healthButton.locator("..");
  for (const tabName of ["cURL", "TypeScript", "CLI", "MCP"] as const) {
    const tab = card.getByRole("tab", { name: tabName, exact: true });
    await tab.click();
    await expect(tab).toHaveAttribute("aria-selected", "true");
  }
  await expect(card.locator("pre code").last()).toContainText('"jsonrpc": "2.0"');

  // Exercise the controlled Try-It panel against GET /api/health.
  const tryItResponse = page.waitForResponse(
    (res) => res.url().endsWith("/api/health") && res.request().method() === "GET",
  );
  await card.getByRole("button", { name: "Send request" }).click();
  expect((await tryItResponse).status()).toBe(200);
  await expect(card.getByText("HTTP 200")).toBeVisible();

  expect(externalRequests).toEqual([]);
});

test("responsive light/dark layout has zero horizontal overflow and /agent.md serves capability-aware Markdown", async ({
  page,
  request,
}) => {
  // Desktop light mode (1366x840)
  await page.setViewportSize({ width: 1366, height: 840 });
  await page.goto("/docs/api");
  await page.evaluate(() => {
    document.documentElement.classList.remove("dark");
  });
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const desktopOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(desktopOverflow).toBe(true);

  // Mobile dark mode (390x844)
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    document.documentElement.classList.add("dark");
  });
  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth <= window.innerWidth,
  );
  expect(mobileOverflow).toBe(true);

  // Verify GET /agent.md
  const agentRes = await request.get("/agent.md");
  expect(agentRes.status()).toBe(200);
  expect(agentRes.headers()["content-type"]).toContain("text/markdown");
  const agentBody = await agentRes.text();
  expect(agentBody).toContain("/api/openapi.json");
  expect(agentBody).toContain("/api/admin/mcp");
});
