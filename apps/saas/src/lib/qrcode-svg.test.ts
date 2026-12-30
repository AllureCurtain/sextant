import { expect, test } from "vitest";
import { buildQrMatrix, renderQrSvg } from "./qrcode-svg";

test("renderQrSvg generates valid ISO 18004 SVG matrices for payment URLs", () => {
  const wechatUrl = "weixin://wxpay/bizpayurl?pr=exampleCode123456";
  const svg = renderQrSvg(wechatUrl);
  expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
  expect(svg.endsWith("</svg>")).toBe(true);
  expect(svg).toContain('viewBox="0 0 41 41"'); // Version 4 (33 modules) + 4-module quiet zone each side
  expect(svg).toContain('fill="#ffffff"');
  expect(svg).toContain('fill="#111827"');
  // Raw payload must never be interpolated into SVG attributes/markup.
  expect(svg).not.toContain("weixin://");

  const { size, modules } = buildQrMatrix(wechatUrl);
  expect(size).toBe(33);
  expect(modules.length).toBe(33 * 33);
  // Top-left finder pattern outer dark border and inner 3x3 center.
  expect(modules[0]).toBe(1);
  expect(modules[3 * size + 3]).toBe(1);
  expect(modules[1 * size + 1]).toBe(0);
  // Dark module at (4 * version + 9, 8).
  expect(modules[(4 * 4 + 9) * size + 8]).toBe(1);
});

test("renderQrSvg supports Version 1 through Version 10 payloads and rejects invalid sizes", () => {
  const short = buildQrMatrix("PAY:12345");
  expect(short.size).toBe(21); // Version 1

  const medium = buildQrMatrix("https://qr.example.test/bax01234567890abcdef");
  expect(medium.size).toBe(33); // 44 bytes -> Version 4

  const version3 = buildQrMatrix("https://qr.example.test/bax0123456789");
  expect(version3.size).toBe(29); // 37 bytes -> Version 3

  const version7 = buildQrMatrix(`https://pay.example.test/checkout/${"a".repeat(80)}`);
  expect(version7.size).toBe(45); // Version 7 (with version info blocks)

  const version10 = buildQrMatrix(`https://pay.example.test/checkout/${"b".repeat(165)}`);
  expect(version10.size).toBe(57); // Version 10

  expect(() => renderQrSvg("")).toThrow(/empty/i);
  expect(() => renderQrSvg("x".repeat(220))).toThrow(/limit/i);
});
