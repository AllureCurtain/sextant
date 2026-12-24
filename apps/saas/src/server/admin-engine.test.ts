import { describe, expect, test, vi } from "vitest";

vi.mock("cloudflare:workers", () => ({
  env: {},
  waitUntil: vi.fn(),
}));

import { resolveOperationRisk } from "../lib/admin-operations";
import { canonicalJson, formatCsv } from "./admin-engine";
import { parseReportCursor } from "./data/investigations";

function encodeBase64Url(input: string): string {
  return Buffer.from(input, "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

describe("canonicalJson", () => {
  test("produces deterministic output regardless of key order across nested objects and arrays", () => {
    const a = {
      z: 1,
      a: { d: true, b: [3, { y: "two", x: "one" }, null], c: undefined },
      m: "hello",
    };
    const b = {
      m: "hello",
      a: { b: [3, { x: "one", y: "two" }, null], d: true },
      z: 1,
    };

    expect(canonicalJson(a)).toBe(canonicalJson(b));
    expect(canonicalJson(a)).toBe(
      '{"a":{"b":[3,{"x":"one","y":"two"},null],"d":true},"m":"hello","z":1}',
    );
  });

  test("serializes primitives and converts undefined array elements to null", () => {
    expect(canonicalJson(null)).toBe("null");
    expect(canonicalJson(42)).toBe("42");
    expect(canonicalJson(false)).toBe("false");
    expect(canonicalJson("text")).toBe('"text"');
    expect(canonicalJson([1, undefined, "x"])).toBe('[1,null,"x"]');
  });
});

describe("formatCsv", () => {
  test("returns empty string for empty input", () => {
    expect(formatCsv([])).toBe("");
  });

  test("applies RFC 4180 quoting for commas, double quotes, and newlines", () => {
    const csv = formatCsv([
      {
        id: "row-1",
        note: 'hello, "world"',
        multiline: "line1\nline2",
        count: 42,
        empty: null,
      },
    ]);

    expect(csv).toBe(
      'id,note,multiline,count,empty\r\nrow-1,"hello, ""world""","line1\nline2",42,',
    );
  });

  test("neutralizes spreadsheet formula-injection prefixes on string cells", () => {
    const csv = formatCsv([
      {
        eq: "=SUM(A1:A2)",
        plus: "+cmd|' /C calc'!A0",
        minus: "-1",
        at: "@foo",
        tab: "\tbar",
        cr: "\rbaz",
        numericNegative: -50,
      },
    ]);

    const lines = csv.split("\r\n");
    expect(lines[0]).toBe("eq,plus,minus,at,tab,cr,numericNegative");
    expect(lines[1]).toBe("'=SUM(A1:A2),'+cmd|' /C calc'!A0,'-1,'@foo,'\tbar,\"'\rbaz\",-50");
  });

  test("collects union of columns across heterogeneous rows", () => {
    const csv = formatCsv([
      { a: "1", b: "2" },
      { b: "3", c: "=1+1" },
    ]);

    expect(csv).toBe("a,b,c\r\n1,2,\r\n,3,'=1+1");
  });
});

describe("resolveOperationRisk", () => {
  test("classifies redemptions.create by per-code and total exposure thresholds", () => {
    expect(
      resolveOperationRisk("redemptions.create", { credits: 10_000, maxTotalClaims: 10 }),
    ).toBe("safe_write");
    expect(resolveOperationRisk("redemptions.create", { credits: 500, maxTotalClaims: 20 })).toBe(
      "safe_write",
    );
    expect(resolveOperationRisk("redemptions.create", { credits: 10_001, maxTotalClaims: 1 })).toBe(
      "high_risk_write",
    );
    expect(resolveOperationRisk("redemptions.create", { credits: 5_000, maxTotalClaims: 21 })).toBe(
      "high_risk_write",
    );
  });

  test("classifies settings.update by setting risk tier", () => {
    expect(resolveOperationRisk("settings.update", { key: "announcement_banner" })).toBe(
      "safe_write",
    );
    expect(resolveOperationRisk("settings.update", { key: "maintenance_mode" })).toBe(
      "high_risk_write",
    );
    expect(resolveOperationRisk("settings.update", { key: "registration_open" })).toBe(
      "high_risk_write",
    );
    expect(resolveOperationRisk("settings.update", { key: "welcome_credits_enabled" })).toBe(
      "high_risk_write",
    );
    expect(resolveOperationRisk("settings.update", { key: "welcome_credits_amount" })).toBe(
      "high_risk_write",
    );
    expect(resolveOperationRisk("settings.update", { key: "welcome_credits_daily_cap" })).toBe(
      "high_risk_write",
    );
  });

  test("classifies human_only, high_risk_write, and unknown operations fail-closed", () => {
    expect(resolveOperationRisk("users.set-role")).toBe("human_only");
    expect(resolveOperationRisk("credits.adjust")).toBe("high_risk_write");
    expect(resolveOperationRisk("approvals.approve")).toBe("human_only");
    expect(resolveOperationRisk("unknown.operation")).toBe("human_only");
  });
});

describe("parseReportCursor", () => {
  test("parses default and numeric offsets", () => {
    expect(parseReportCursor("orders", undefined)).toEqual({ mode: "offset", offset: 0 });
    expect(parseReportCursor("orders", undefined, 40)).toEqual({ mode: "offset", offset: 40 });
    expect(parseReportCursor("orders", "0")).toEqual({ mode: "offset", offset: 0 });
    expect(parseReportCursor("ledger", "120")).toEqual({ mode: "offset", offset: 120 });
  });

  test("parses valid base64url keyset cursors for keyset-enabled reports", () => {
    const token = encodeBase64Url(JSON.stringify({ ts: 1_735_000_000_000, id: "led_abc123" }));
    expect(parseReportCursor("ledger", token)).toEqual({
      mode: "keyset",
      ts: 1_735_000_000_000,
      id: "led_abc123",
    });
    expect(parseReportCursor("audit", token)).toEqual({
      mode: "keyset",
      ts: 1_735_000_000_000,
      id: "led_abc123",
    });
  });

  test("rejects negative offsets, malformed cursors, invalid keyset payloads, and keyset cursors on offset-only reports", () => {
    const validKeyset = encodeBase64Url(JSON.stringify({ ts: 1_735_000_000_000, id: "row-1" }));
    const negativeTs = encodeBase64Url(JSON.stringify({ ts: -1, id: "row-1" }));
    const extraKey = encodeBase64Url(JSON.stringify({ ts: 100, id: "row-1", extra: true }));
    const badJson = encodeBase64Url("{not-json");

    expect(parseReportCursor("orders", "-1")).toBeNull();
    expect(parseReportCursor("orders", undefined, -5)).toBeNull();
    expect(parseReportCursor("orders", "12.5")).toBeNull();
    expect(parseReportCursor("orders", "10000000")).toBeNull();
    expect(parseReportCursor("orders", validKeyset)).toBeNull();
    expect(parseReportCursor("revenue", validKeyset)).toBeNull();
    expect(parseReportCursor("ledger", "not!valid!cursor")).toBeNull();
    expect(parseReportCursor("ledger", negativeTs)).toBeNull();
    expect(parseReportCursor("ledger", extraKey)).toBeNull();
    expect(parseReportCursor("ledger", badJson)).toBeNull();
  });
});
