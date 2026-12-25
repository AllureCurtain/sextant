import { createRequire } from "node:module";
import { execFile } from "node:child_process";
import { resolve } from "node:path";
import { promisify } from "node:util";
const execute = promisify(execFile);

export const origin = process.env.SAAS_SITE_URL ?? "http://localhost:3100";
export async function register(extraHeaders: Record<string, string> = {}) {
  const response = await fetch(`${origin}/api/auth/sign-up/email`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Origin: origin,
      "CF-Connecting-IP": crypto.randomUUID(),
      ...extraHeaders,
    },
    body: JSON.stringify({
      name: "Acceptance User",
      email: `test-${crypto.randomUUID()}@example.test`,
      password: "Acceptance-password-7381!",
    }),
  });
  if (!response.ok) throw new Error(`Registration failed: ${response.status}`);
  const body = await response.json();
  return {
    userId: body.user.id as string,
    headers: {
      Cookie: response.headers
        .getSetCookie()
        .map((cookie) => cookie.split(";")[0])
        .join("; "),
      Origin: origin,
      "Content-Type": "application/json",
      "CF-Connecting-IP": crypto.randomUUID(),
    },
  };
}
export type Account = Awaited<ReturnType<typeof register>>;
export async function api(
  account: Account,
  path: string,
  method = "GET",
  body?: unknown,
  headers = {},
) {
  return fetch(`${origin}/api/${path}`, {
    method,
    headers: { ...account.headers, ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}
export async function checkout(
  account: Account,
  productCode = "credit-pack",
  key = crypto.randomUUID(),
) {
  const response = await api(
    account,
    "checkout",
    "POST",
    { productCode },
    { "Idempotency-Key": key },
  );
  if (!response.ok) throw new Error(`Checkout failed: ${response.status} ${await response.text()}`);
  const item = await response.json();
  return { ...item, sessionId: new URL(item.url).pathname.split("/").at(-1), key } as {
    url: string;
    orderId: string;
    sessionId: string;
    key: string;
  };
}
export async function provider(path: string, body?: unknown) {
  const response = await fetch(`http://127.0.0.1:3400/__test/${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!response.ok) throw new Error(`Provider double failed: ${await response.text()}`);
  return response.json();
}
export const emit = (type: string, objectId: string, options = {}) =>
  provider("event", { type, objectId, ...options });
export const balance = (account: Account) =>
  api(account, "entitlement").then((response) => response.json());
export const entries = (account: Account) =>
  api(account, "credits/ledger").then((response) => response.json());
export async function sql(
  query: string,
  directory = process.env.SEXTANT_TEST_RUN!,
  config = resolve(directory, "wrangler.json"),
) {
  if (process.env.SEXTANT_TEST_DATABASE === "postgres") {
    const { Pool } = createRequire(resolve("apps/saas/package.json"))("pg");
    const pool = new Pool({ connectionString: process.env.SEXTANT_TEST_DATABASE_URL, max: 1 });
    let closing = false;
    pool.on("error", (error: { code?: string }) => {
      if (closing || error?.code === "57P01") return;
      console.error("PostgreSQL pool error:", error?.code ?? "unknown");
    });
    try {
      const result = await pool.query(query);
      const output = Array.isArray(result) ? result.at(-1) : result;
      return output.rows.map((row: Record<string, unknown>) =>
        Object.fromEntries(
          Object.entries(row).map(([key, value]) => {
            const type = output.fields.find(
              (field: { name: string }) => field.name === key,
            )?.dataTypeID;
            if ((type === 20 || type === 16) && value !== null) {
              const number = Number(value);
              if (!Number.isSafeInteger(number))
                throw new Error("Unsafe database integer in test fixture");
              return [key, number];
            }
            return [key, value];
          }),
        ),
      );
    } finally {
      closing = true;
      await pool.end();
    }
  }
  const { stdout: text } = await execute(
    process.platform === "win32" ? "pnpm.cmd" : "pnpm",
    [
      "--filter",
      "@sextant/saas",
      "exec",
      "wrangler",
      "d1",
      "execute",
      "DB",
      "--local",
      "--persist-to",
      resolve(directory, "state"),
      "--config",
      config,
      "--command",
      query,
      "--json",
    ],
    { encoding: "utf8" },
  );
  return JSON.parse(text.slice(text.search(/\[\s*\{/)))[0].results as Record<string, unknown>[];
}
