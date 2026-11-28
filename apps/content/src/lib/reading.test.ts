import { describe, expect, it } from "vitest";
import { prepareReading } from "./reading";
describe("article navigation", () => {
  it("gives Markdown output stable anchors, decodes labels and handles repeated headings", () => {
    const result = prepareReading(
      "<h2>Write &amp; <em>publish</em></h2><h3>Next step</h3><h2>Write &amp; <em>publish</em></h2>",
    );
    expect(result.headings).toEqual([
      { id: "section-write-publish", text: "Write & publish", level: 2 },
      { id: "section-next-step", text: "Next step", level: 3 },
      { id: "section-write-publish-2", text: "Write & publish", level: 2 },
    ]);
    expect(result.html).toContain('id="section-write-publish-2"');
    expect(prepareReading(result.html).html).toBe(result.html);
  });
  it("preserves sanitized Ghost links and avoids IDs already used by other elements", () => {
    const result = prepareReading(
      '<p id="section-next">Intro</p><h2 id="ghost-first">First</h2><a href="#ghost-first">Jump</a><h2>Next</h2><h4>Details</h4>',
    );
    expect(result.headings.map((h) => h.id)).toEqual(["ghost-first", "section-next-2"]);
    expect(result.html).toContain('href="#ghost-first"');
    expect(result.html).toContain('id="section-details"');
  });
  it("handles empty, non-Latin and duplicate authored headings without duplicate generated IDs", () => {
    const result = prepareReading(
      '<h2></h2><h2>\u4f60\u597d</h2><h2 id="ghost-a">One</h2><h2 id="ghost-a">Two</h2>',
    );
    expect(result.headings.map((h) => h.id)).toEqual([
      "section-\u4f60\u597d",
      "ghost-a",
      "section-two",
    ]);
    expect(prepareReading("<p>Short answer.</p>").headings).toEqual([]);
    expect(prepareReading("<p>Short answer.</p>").minutes).toBe(1);
  });
});
