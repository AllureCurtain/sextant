#!/usr/bin/env node
import { parseArgs } from "node:util";

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      id: { type: "string" },
      cursor: { type: "string" },
      help: { type: "boolean", short: "h" },
    },
  });
  if (values.help) {
    console.log("pnpm admin list | pnpm admin <report> [--id ID] [--cursor CURSOR]");
    return;
  }
  const key = process.env.SEXTANT_ADMIN_KEY;
  if (!key || !process.env.SEXTANT_ADMIN_URL)
    throw new Error("Set SEXTANT_ADMIN_URL and SEXTANT_ADMIN_KEY");
  const base = new URL(process.env.SEXTANT_ADMIN_URL);
  const local =
    base.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname);
  if (
    (base.protocol !== "https:" && !local) ||
    base.username ||
    base.password ||
    base.pathname !== "/" ||
    base.search ||
    base.hash
  )
    throw new Error("Set the HTTPS app origin or a local development origin");
  const [name = "list"] = positionals;
  if (positionals.length > 1 || !/^[a-z]+$/.test(name))
    throw new Error("Use one report name from pnpm admin list");
  const url = new URL("/api/admin/reports", base);
  async function request() {
    const response = await fetch(url, {
      headers: { Authorization: `Bearer ${key}` },
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw new Error(`Admin request failed (HTTP ${response.status})`);
    return response.json();
  }
  const discovery = await request();
  if (name === "list") return discovery;
  if (!discovery.reports.includes(name)) throw new Error("Report unavailable");
  url.pathname += "/" + name;
  if (values.id) url.searchParams.set("q", values.id);
  if (values.cursor) url.searchParams.set("cursor", values.cursor);
  return request();
}

try {
  const result = await main();
  if (result) console.log(JSON.stringify(result, null, 2));
} catch (error) {
  console.error(error instanceof TypeError ? "Check the app origin and connection" : error.message);
  process.exitCode = 1;
}
