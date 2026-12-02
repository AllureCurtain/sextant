import { expect, test } from "vitest";
import { probeMonitor } from "./monitor-probe.mjs";
const config = {
  origin: "https://staging.example.test",
  token: "private-ops",
  email: "synthetic@example.test",
  password: "private-password",
};
test("probes use Workers-compatible manual redirects and never follow credential redirects", async () => {
  const paths: string[] = [];
  const result = await probeMonitor(config, async (url: URL, options: RequestInit) => {
    expect(options.redirect).toBe("manual");
    paths.push(url.pathname);
    return new Response(null, { status: 302, headers: { Location: "https://foreign.example/" } });
  });
  expect(paths).toEqual(["/api/ready", "/api/auth/sign-in/email"]);
  expect(result.healthy).toBe(false);
  expect(JSON.stringify(result)).not.toMatch(/private-|synthetic@|foreign/);
});
test("completed probe preserves every check and logs out without exposing its cookie", async () => {
  const result = await probeMonitor(config, async (url: URL, options: RequestInit) => {
    if (url.pathname === "/api/ready") return Response.json({ ready: true });
    if (url.pathname === "/api/auth/sign-in/email")
      return Response.json(
        { user: { id: "synthetic" } },
        { headers: { "Set-Cookie": "session=private-session; HttpOnly" } },
      );
    expect((options.headers as Record<string, string>).Cookie).toBe("session=private-session");
    if (url.pathname === "/api/entitlement") return Response.json({ credits: 10, creditDebt: 0 });
    if (url.pathname === "/api/files") return Response.json({ files: [] });
    return Response.json({ ok: true });
  });
  expect(result.healthy).toBe(true);
  expect(Object.values(result.checks)).toEqual(["ok", "ok", "ok", "ok", "ok"]);
  expect(JSON.stringify(result)).not.toContain("private-session");
});
