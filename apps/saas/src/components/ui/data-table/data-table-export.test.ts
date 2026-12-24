import { describe, expect, it } from "vitest";
import { buildCsvContent, sanitizeCsvCell } from "./data-table-export";

describe("sanitizeCsvCell", () => {
  it("neutralizes spreadsheet formula injection triggers", () => {
    expect(sanitizeCsvCell("=SUM(A1:A10)")).toBe("'=SUM(A1:A10)");
    expect(sanitizeCsvCell("+cmd|' /C calc'!A0")).toBe("'+cmd|' /C calc'!A0");
    expect(sanitizeCsvCell("-2+3+cmd|' /C calc'!A0")).toBe("'-2+3+cmd|' /C calc'!A0");
    expect(sanitizeCsvCell("@SUM(1+1)*cmd")).toBe("'@SUM(1+1)*cmd");
    expect(sanitizeCsvCell("\t1+1")).toBe("'\t1+1");
    expect(sanitizeCsvCell("\r1+1")).toBe(`"'\r1+1"`);
  });

  it("neutralizes formula payloads that also require RFC 4180 quoting", () => {
    expect(sanitizeCsvCell('=HYPERLINK("https://evil.example","Click")')).toBe(
      `"'=HYPERLINK(""https://evil.example"",""Click"")"`,
    );
  });

  it("escapes commas, double quotes, and newlines per RFC 4180", () => {
    expect(sanitizeCsvCell("Seattle, WA")).toBe('"Seattle, WA"');
    expect(sanitizeCsvCell('He said "hello"')).toBe('"He said ""hello"""');
    expect(sanitizeCsvCell("line 1\nline 2")).toBe('"line 1\nline 2"');
    expect(sanitizeCsvCell("line 1\r\nline 2")).toBe('"line 1\r\nline 2"');
  });

  it("handles null, undefined, primitives, dates, and objects cleanly", () => {
    expect(sanitizeCsvCell(null)).toBe("");
    expect(sanitizeCsvCell(undefined)).toBe("");
    expect(sanitizeCsvCell(0)).toBe("0");
    expect(sanitizeCsvCell(42)).toBe("42");
    expect(sanitizeCsvCell(-15)).toBe("'-15");
    expect(sanitizeCsvCell(true)).toBe("true");
    expect(sanitizeCsvCell(new Date("2026-01-15T12:00:00.000Z"))).toBe("2026-01-15T12:00:00.000Z");
    expect(sanitizeCsvCell({ plan: "pro" })).toBe('"{""plan"":""pro""}"');
  });
});

describe("buildCsvContent", () => {
  it("returns an empty string for empty arrays", () => {
    expect(buildCsvContent([])).toBe("");
  });

  it("serializes headers and rows with sparse columns and formula protection", () => {
    const csv = buildCsvContent([
      { id: "usr_1", email: "alice@example.com", note: "=1+1" },
      { id: "usr_2", email: null, note: 'VIP, "founder"', role: "admin" },
    ]);

    expect(csv).toBe(
      [
        "id,email,note,role",
        "usr_1,alice@example.com,'=1+1,",
        'usr_2,,"VIP, ""founder""",admin',
      ].join("\r\n"),
    );
  });
});
