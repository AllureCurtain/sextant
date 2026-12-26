import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test } from "vitest";
import { runCli } from "./cli.ts";
import { EXIT_CODES } from "./client.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

function toRequestUrl(input: string | URL | Request): URL {
  if (input instanceof URL) return input;
  return new URL(typeof input === "string" ? input : input.url);
}

function createCapture() {
  let out = "";
  let err = "";
  return {
    stdout: {
      write(chunk: string) {
        out += chunk;
        return true;
      },
    },
    stderr: {
      write(chunk: string) {
        err += chunk;
        return true;
      },
    },
    get out() {
      return out;
    },
    get err() {
      return err;
    },
  };
}

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json", ...headers },
  });
}

function createTempConfig(content: unknown) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "sextant-admin-cli-"));
  tempDirs.push(dir);
  const configPath = path.join(dir, "admin.json");
  writeFileSync(configPath, JSON.stringify(content, null, 2), "utf8");
  return configPath;
}

const DEFAULT_ENV = {
  SEXTANT_ADMIN_URL: "https://app.example.test",
  SEXTANT_ADMIN_KEY: "sk_admin_0123456789abcdef0123456789abcdef",
};

describe("admin-cli", () => {
  test("supports legacy shorthands `list` and `orders --id ... --cursor ...`", async () => {
    const calls: Array<{ url: URL; method: string; headers: Headers }> = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = toRequestUrl(input);
      calls.push({ url, method: init?.method ?? "GET", headers: new Headers(init?.headers) });
      if (url.pathname === "/api/admin/reports") {
        return jsonResponse({ reports: ["orders", "ledger"] });
      }
      return jsonResponse({ rows: [{ orderId: "ord_1", status: "paid" }], next: null });
    };

    const listCap = createCapture();
    const listCode = await runCli(["list"], {
      fetchImpl,
      env: DEFAULT_ENV,
      stdout: listCap.stdout,
      stderr: listCap.stderr,
      isTTY: false,
    });
    expect(listCode).toBe(EXIT_CODES.OK);
    expect(JSON.parse(listCap.out)).toEqual({ reports: ["orders", "ledger"] });
    expect(calls[0].url.pathname).toBe("/api/admin/reports");
    expect(calls[0].headers.get("authorization")).toBe(`Bearer ${DEFAULT_ENV.SEXTANT_ADMIN_KEY}`);

    const ordersCap = createCapture();
    const ordersCode = await runCli(["orders", "--id", "ord_1", "--cursor", "c1"], {
      fetchImpl,
      env: DEFAULT_ENV,
      stdout: ordersCap.stdout,
      stderr: ordersCap.stderr,
      isTTY: false,
    });
    expect(ordersCode).toBe(EXIT_CODES.OK);
    expect(JSON.parse(ordersCap.out)).toEqual({
      rows: [{ orderId: "ord_1", status: "paid" }],
      next: null,
    });
    expect(calls[1].url.pathname).toBe("/api/admin/reports/orders");
    expect(calls[1].url.searchParams.get("q")).toBe("ord_1");
    expect(calls[1].url.searchParams.get("cursor")).toBe("c1");
  });

  test("handles schema, schema --op, auth status, and auth profiles without exposing keys", async () => {
    const secretKey = "sk_admin_aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa";
    const configPath = createTempConfig({
      defaultProfile: "prod",
      profiles: {
        prod: { url: "https://prod.example.test", key: secretKey },
        staging: { url: "http://localhost:3100", key: "sk_admin_bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb" },
      },
    });

    const fetchImpl: typeof fetch = async (input) => {
      const url = toRequestUrl(input);
      expect(url.pathname).toBe("/api/admin/schema");
      return jsonResponse({
        actor: { actorId: "usr_1", channel: "api", scopes: ["overview", "credits:adjust"] },
        capabilities: { billing: true, credits: true },
        operations: [
          { name: "overview.get", kind: "read" },
          { name: "credits.adjust", kind: "high_risk_write" },
        ],
      });
    };

    // auth profiles must never expose raw keys
    const profilesCap = createCapture();
    const profilesCode = await runCli(["auth", "profiles"], {
      env: {},
      configPath,
      stdout: profilesCap.stdout,
      stderr: profilesCap.stderr,
      isTTY: false,
    });
    expect(profilesCode).toBe(EXIT_CODES.OK);
    expect(profilesCap.out).not.toContain(secretKey);
    expect(profilesCap.out).not.toContain("sk_admin_");
    expect(JSON.parse(profilesCap.out)).toEqual({
      defaultProfile: "prod",
      profiles: [
        { name: "prod", url: "https://prod.example.test", default: true },
        { name: "staging", url: "http://localhost:3100", default: false },
      ],
    });

    // auth status uses default profile when env is empty and never prints key
    const statusCap = createCapture();
    const statusCode = await runCli(["auth", "status"], {
      fetchImpl,
      env: {},
      configPath,
      stdout: statusCap.stdout,
      stderr: statusCap.stderr,
      isTTY: false,
    });
    expect(statusCode).toBe(EXIT_CODES.OK);
    expect(statusCap.out).not.toContain(secretKey);
    expect(JSON.parse(statusCap.out)).toMatchObject({
      url: "https://prod.example.test",
      profile: "prod",
      actor: { actorId: "usr_1" },
      capabilities: { billing: true, credits: true },
    });

    // schema and schema --op
    const schemaCap = createCapture();
    expect(
      await runCli(["schema"], {
        fetchImpl,
        env: {},
        configPath,
        stdout: schemaCap.stdout,
        stderr: schemaCap.stderr,
        isTTY: false,
      }),
    ).toBe(EXIT_CODES.OK);
    expect(JSON.parse(schemaCap.out).operations).toHaveLength(2);

    const filteredCap = createCapture();
    expect(
      await runCli(["schema", "--op", "credits.adjust"], {
        fetchImpl,
        env: {},
        configPath,
        stdout: filteredCap.stdout,
        stderr: filteredCap.stderr,
        isTTY: false,
      }),
    ).toBe(EXIT_CODES.OK);
    expect(JSON.parse(filteredCap.out).operations).toEqual([
      { name: "credits.adjust", kind: "high_risk_write" },
    ]);
  });

  test("executes overview, orders list, users list, and users ban --dry-run", async () => {
    const requests: Array<{ method: string; url: URL; body: unknown; headers: Headers }> = [];
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = toRequestUrl(input);
      const body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : undefined;
      requests.push({
        method: init?.method ?? "GET",
        url,
        body,
        headers: new Headers(init?.headers),
      });
      return jsonResponse({ ok: true, rows: [], users: [] });
    };

    const run = async (args: string[]) => {
      const cap = createCapture();
      const code = await runCli(args, {
        fetchImpl,
        env: DEFAULT_ENV,
        stdout: cap.stdout,
        stderr: cap.stderr,
        isTTY: false,
      });
      return { code, cap };
    };

    expect((await run(["overview", "--days", "7"])).code).toBe(EXIT_CODES.OK);
    expect(requests[0].url.pathname).toBe("/api/admin/overview");
    expect(requests[0].url.searchParams.get("days")).toBe("7");

    expect(
      (await run(["orders", "list", "--status", "paid", "--currency", "usd", "--limit", "10"]))
        .code,
    ).toBe(EXIT_CODES.OK);
    expect(requests[1].url.pathname).toBe("/api/admin/reports/orders");
    expect(requests[1].url.searchParams.get("status")).toBe("paid");
    expect(requests[1].url.searchParams.get("currency")).toBe("usd");
    expect(requests[1].url.searchParams.get("limit")).toBe("10");

    expect((await run(["users", "list", "--role", "admin", "--status", "active"])).code).toBe(
      EXIT_CODES.OK,
    );
    expect(requests[2].url.pathname).toBe("/api/admin/users");
    expect(requests[2].url.searchParams.get("role")).toBe("admin");
    expect(requests[2].url.searchParams.get("status")).toBe("active");

    expect((await run(["users", "ban", "usr_99", "--reason", "fraud", "--dry-run"])).code).toBe(
      EXIT_CODES.OK,
    );
    expect(requests[3].method).toBe("POST");
    expect(requests[3].url.pathname).toBe("/api/admin/users/usr_99/actions");
    expect(requests[3].body).toEqual({
      action: "ban",
      reason: "fraud",
      expiresInDays: null,
      confirmation: "CONFIRM",
      dryRun: true,
    });
    // Dry run does not need an auto-generated idempotency key
    expect(requests[3].headers.get("idempotency-key")).toBeNull();
  });

  test("returns EXIT_CODES.PENDING_APPROVAL (4) and auto-attaches UUID Idempotency-Key on 202 pending_approval", async () => {
    let seenIdemKey: string | null = null;
    let seenBody: unknown = null;
    const fetchImpl: typeof fetch = async (_input, init) => {
      seenIdemKey = new Headers(init?.headers).get("idempotency-key");
      seenBody = typeof init?.body === "string" ? JSON.parse(init.body) : null;
      return jsonResponse(
        {
          status: "pending_approval",
          approvalId: "apr_123",
          operation: "credits.adjust",
          riskTier: "L3",
          expiresAt: 1_800_000_000_000,
          reviewPath: "/admin/security/approvals",
        },
        202,
      );
    };

    const cap = createCapture();
    const code = await runCli(
      ["credits", "adjust", "--user", "usr_42", "--delta", "100", "--reason", "promo grant"],
      {
        fetchImpl,
        env: DEFAULT_ENV,
        stdout: cap.stdout,
        stderr: cap.stderr,
        isTTY: false,
      },
    );

    expect(code).toBe(EXIT_CODES.PENDING_APPROVAL);
    expect(seenIdemKey).toMatch(UUID_RE);
    expect(seenBody).toEqual({
      userId: "usr_42",
      delta: 100,
      reason: "promo grant",
      allowDebt: false,
    });
    expect(JSON.parse(cap.out)).toMatchObject({
      status: "pending_approval",
      approvalId: "apr_123",
    });
  });

  test("maps 409 to EXIT_CODES.CONFLICT (5) and 401/403 to EXIT_CODES.AUTH (3)", async () => {
    const conflictCap = createCapture();
    const conflictCode = await runCli(
      [
        "settings",
        "set",
        "announcement_banner",
        '{"enabled":true,"text":"Hi","href":null}',
        "--expected-version",
        "0",
        "--reason",
        "update banner",
      ],
      {
        fetchImpl: async () => jsonResponse({ error: "Setting version conflict" }, 409),
        env: DEFAULT_ENV,
        stdout: conflictCap.stdout,
        stderr: conflictCap.stderr,
        isTTY: false,
      },
    );
    expect(conflictCode).toBe(EXIT_CODES.CONFLICT);
    expect(conflictCap.err).toContain("Setting version conflict");

    for (const status of [401, 403]) {
      const authCap = createCapture();
      const authCode = await runCli(["list"], {
        fetchImpl: async () => jsonResponse({ error: "Forbidden" }, status),
        env: DEFAULT_ENV,
        stdout: authCap.stdout,
        stderr: authCap.stderr,
        isTTY: false,
      });
      expect(authCode).toBe(EXIT_CODES.AUTH);
    }
  });

  test("returns EXIT_CODES.VALIDATION (2) for invalid URL, missing --reason, or malformed JSON", async () => {
    // Non-loopback http URL rejected
    const urlCap = createCapture();
    expect(
      await runCli(["list"], {
        env: { SEXTANT_ADMIN_URL: "http://evil.example.com", SEXTANT_ADMIN_KEY: "sk_admin_123" },
        stdout: urlCap.stdout,
        stderr: urlCap.stderr,
        isTTY: false,
      }),
    ).toBe(EXIT_CODES.VALIDATION);

    // URL with path rejected
    const pathUrlCap = createCapture();
    expect(
      await runCli(["list"], {
        env: {
          SEXTANT_ADMIN_URL: "https://app.example.test/subpath",
          SEXTANT_ADMIN_KEY: "sk_admin_123",
        },
        stdout: pathUrlCap.stdout,
        stderr: pathUrlCap.stderr,
        isTTY: false,
      }),
    ).toBe(EXIT_CODES.VALIDATION);

    // Missing required --reason on users ban
    const reasonCap = createCapture();
    expect(
      await runCli(["users", "ban", "usr_1"], {
        env: DEFAULT_ENV,
        stdout: reasonCap.stdout,
        stderr: reasonCap.stderr,
        isTTY: false,
      }),
    ).toBe(EXIT_CODES.VALIDATION);
    expect(reasonCap.err).toContain("--reason");

    // Bad JSON on settings set
    const jsonCap = createCapture();
    expect(
      await runCli(["settings", "set", "announcement_banner", "{bad-json", "--reason", "test"], {
        env: DEFAULT_ENV,
        stdout: jsonCap.stdout,
        stderr: jsonCap.stderr,
        isTTY: false,
      }),
    ).toBe(EXIT_CODES.VALIDATION);
    expect(jsonCap.err).toContain("JSON");
  });

  test("renders aligned table for --format table and JSON when non-TTY by default", async () => {
    const payload = {
      rows: [
        { orderId: "ord_1", status: "paid", paidCents: 900 },
        { orderId: "ord_2", status: "refunded", paidCents: 1900 },
      ],
      next: "cursor_next_2",
    };
    const fetchImpl: typeof fetch = async () => jsonResponse(payload);

    // Non-TTY default -> JSON
    const jsonCap = createCapture();
    expect(
      await runCli(["orders", "list"], {
        fetchImpl,
        env: DEFAULT_ENV,
        stdout: jsonCap.stdout,
        stderr: jsonCap.stderr,
        isTTY: false,
      }),
    ).toBe(EXIT_CODES.OK);
    expect(JSON.parse(jsonCap.out)).toEqual(payload);

    // Explicit --format table -> aligned columns + next footer
    const tableCap = createCapture();
    expect(
      await runCli(["orders", "list", "--format", "table"], {
        fetchImpl,
        env: DEFAULT_ENV,
        stdout: tableCap.stdout,
        stderr: tableCap.stderr,
        isTTY: false,
      }),
    ).toBe(EXIT_CODES.OK);
    const lines = tableCap.out.trim().split("\n");
    expect(lines[0]).toContain("orderId");
    expect(lines[0]).toContain("status");
    expect(lines[0]).toContain("paidCents");
    expect(lines[1]).toMatch(/^-+\s+-+\s+-+$/);
    expect(lines[2]).toContain("ord_1");
    expect(lines[3]).toContain("ord_2");
    expect(lines[4]).toBe("next: cursor_next_2");
  });

  test("explicit --profile overrides ambient env vars and rejects incomplete profiles", async () => {
    const stagingKey = "sk_admin_staging_111111111111111111111111";
    const configPath = createTempConfig({
      defaultProfile: "prod",
      profiles: {
        prod: { url: "https://prod.example.test", key: "sk_admin_prod_00000000000000000000000000" },
        staging: { url: "http://localhost:3100", key: stagingKey },
        incomplete: { url: "https://incomplete.example.test" },
      },
    });

    let seenUrl = "";
    let seenAuth = "";
    const fetchImpl: typeof fetch = async (input, init) => {
      const url = toRequestUrl(input);
      seenUrl = url.origin;
      seenAuth = new Headers(init?.headers).get("authorization") ?? "";
      return jsonResponse({ reports: ["orders"] });
    };

    // Explicit --profile staging must win over ambient DEFAULT_ENV
    const stagingCap = createCapture();
    const stagingCode = await runCli(["--profile", "staging", "list"], {
      fetchImpl,
      env: DEFAULT_ENV,
      configPath,
      stdout: stagingCap.stdout,
      stderr: stagingCap.stderr,
      isTTY: false,
    });
    expect(stagingCode).toBe(EXIT_CODES.OK);
    expect(seenUrl).toBe("http://localhost:3100");
    expect(seenAuth).toBe(`Bearer ${stagingKey}`);

    // Incomplete explicit profile must fail with EXIT_CODES.VALIDATION instead of falling back to ambient env
    const incompleteCap = createCapture();
    const incompleteCode = await runCli(["--profile", "incomplete", "list"], {
      fetchImpl,
      env: DEFAULT_ENV,
      configPath,
      stdout: incompleteCap.stdout,
      stderr: incompleteCap.stderr,
      isTTY: false,
    });
    expect(incompleteCode).toBe(EXIT_CODES.VALIDATION);
    expect(incompleteCap.err).toContain('Profile "incomplete"');
  });

  test("surfaces auto-generated idempotencyKey on stderr when a mutation fails", async () => {
    let sentKey: string | null = null;
    const fetchImpl: typeof fetch = async (_input, init) => {
      sentKey = new Headers(init?.headers).get("idempotency-key");
      return jsonResponse({ error: "Temporary upstream timeout" }, 503);
    };

    const cap = createCapture();
    const code = await runCli(
      ["credits", "adjust", "--user", "usr_42", "--delta", "25", "--reason", "recovery test"],
      {
        fetchImpl,
        env: DEFAULT_ENV,
        stdout: cap.stdout,
        stderr: cap.stderr,
        isTTY: false,
      },
    );

    expect(code).toBe(EXIT_CODES.ERROR);
    expect(sentKey).toMatch(UUID_RE);
    expect(cap.err).toContain("Temporary upstream timeout");
    expect(cap.err).toContain(`Idempotency-Key: ${sentKey}`);
    expect(cap.err).toContain(`--idempotency-key ${sentKey}`);
  });

  test("exports operational reports as CSV or JSON via /api/admin/reports/:name/export", async () => {
    const requests: Array<{ url: URL; accept: string | null }> = [];
    const csvPayload = "orderId,status,paidCents\nord_1,paid,900\n";
    const jsonPayload = { rows: [{ orderId: "ord_1", status: "paid", paidCents: 900 }] };

    const fetchImpl: typeof fetch = async (input, init) => {
      const url = toRequestUrl(input);
      const headers = new Headers(init?.headers);
      requests.push({ url, accept: headers.get("accept") });
      if (url.searchParams.get("format") === "json") {
        return jsonResponse(jsonPayload);
      }
      return new Response(csvPayload, {
        status: 200,
        headers: { "content-type": "text/csv; charset=utf-8" },
      });
    };

    // CSV export to stdout
    const csvCap = createCapture();
    const csvCode = await runCli(
      [
        "export",
        "orders",
        "--export-format",
        "csv",
        "--status",
        "paid",
        "--currency",
        "usd",
        "--projection",
        "full",
        "--limit",
        "50",
      ],
      {
        fetchImpl,
        env: DEFAULT_ENV,
        stdout: csvCap.stdout,
        stderr: csvCap.stderr,
        isTTY: false,
      },
    );
    expect(csvCode).toBe(EXIT_CODES.OK);
    expect(csvCap.out).toBe(csvPayload);
    expect(requests[0].url.pathname).toBe("/api/admin/reports/orders/export");
    expect(requests[0].url.searchParams.get("format")).toBe("csv");
    expect(requests[0].url.searchParams.get("status")).toBe("paid");
    expect(requests[0].url.searchParams.get("currency")).toBe("usd");
    expect(requests[0].url.searchParams.get("projection")).toBe("full");
    expect(requests[0].url.searchParams.get("limit")).toBe("50");

    // JSON export to stdout
    const jsonCap = createCapture();
    const jsonCode = await runCli(["export", "orders", "--export-format", "json", "--q", "ord_1"], {
      fetchImpl,
      env: DEFAULT_ENV,
      stdout: jsonCap.stdout,
      stderr: jsonCap.stderr,
      isTTY: false,
    });
    expect(jsonCode).toBe(EXIT_CODES.OK);
    expect(JSON.parse(jsonCap.out)).toEqual(jsonPayload);
    expect(requests[1].url.pathname).toBe("/api/admin/reports/orders/export");
    expect(requests[1].url.searchParams.get("format")).toBe("json");
    expect(requests[1].url.searchParams.get("q")).toBe("ord_1");

    // CSV export to --out file
    const outDir = mkdtempSync(path.join(os.tmpdir(), "sextant-admin-export-"));
    tempDirs.push(outDir);
    const outFile = path.join(outDir, "orders.csv");
    const outCap = createCapture();
    const outCode = await runCli(["export", "orders", "--export-format", "csv", "--out", outFile], {
      fetchImpl,
      env: DEFAULT_ENV,
      stdout: outCap.stdout,
      stderr: outCap.stderr,
      isTTY: false,
    });
    expect(outCode).toBe(EXIT_CODES.OK);
    expect(readFileSync(outFile, "utf8")).toBe(csvPayload);
    expect(JSON.parse(outCap.out)).toMatchObject({
      ok: true,
      report: "orders",
      format: "csv",
      out: outFile,
    });
  });
});
