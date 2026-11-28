import { describe, expect, it } from "vitest";
import { KEYWORDS } from "../data/keywords";
import { legacyQuestionRedirects } from "./legacy-redirects";

describe("published question migrations", () => {
  it("keeps every historical URL pointed at an existing non-standalone answer", () => {
    const redirects = legacyQuestionRedirects();
    expect(redirects).toHaveLength(80);
    expect(new Set(redirects.map((entry) => entry.from)).size).toBe(80);
    expect(redirects).toContainEqual({
      from: "/keywords/d1-database/questions/can-two-apps-share-a-d1-database",
      to: "/keywords/d1-database/questions/#can-two-apps-share-a-d1-database",
    });
  });
  it("rejects removed, revived, invalid and duplicate destinations", () => {
    const row = KEYWORDS[0];
    const slug = row.faq[0].slug;
    const registry = { [row.slug]: [slug] };
    expect(() => legacyQuestionRedirects([], registry)).toThrow("Missing legacy topic");
    expect(() => legacyQuestionRedirects([{ ...row, faq: [] }], registry)).toThrow("missing");
    expect(() =>
      legacyQuestionRedirects([{ ...row, faq: [{ ...row.faq[0], standalone: true }] }], registry),
    ).toThrow("standalone");
    expect(() => legacyQuestionRedirects([row], { [row.slug]: [slug, slug] })).toThrow("duplicate");
    expect(() => legacyQuestionRedirects([row], { [row.slug]: ["../elsewhere"] })).toThrow(
      "Invalid",
    );
  });
});
