import { describe, expect, it } from "vitest";
import { publicationInventory, productEntry, siteOrigin } from "./publication";

const draft = {
  id: "stable-id",
  slug: "first-guide",
  title: "A guide",
  description: "Useful steps",
  type: "tutorial",
  status: "draft",
  author: { name: "Editor", type: "Person" },
  published: "2026-11-20",
  updated: "2026-11-20",
  sources: [{ title: "Evidence", url: "https://example.org/source" }],
  body: "A real answer",
  cta: { label: "Try", target: "/signup" },
};
describe("publication lifecycle", () => {
  it("keeps drafts out, publishes, edits without changing URL, redirects a rename and removes a withdrawal", () => {
    expect(publicationInventory([draft]).published).toEqual([]);
    const live = { ...draft, status: "published" };
    expect(publicationInventory([live]).published[0].slug).toBe("first-guide");
    const edit = {
      ...live,
      title: "An improved answer",
      body: "Updated useful steps",
      updated: "2026-11-21",
    };
    expect(publicationInventory([edit]).published[0].slug).toBe("first-guide");
    const renamed = { ...edit, slug: "better-guide", aliases: ["first-guide"] };
    expect(publicationInventory([renamed]).redirects).toEqual([
      { from: "/guides/first-guide", to: "/guides/better-guide/" },
    ]);
    const withdrawn = publicationInventory([{ ...renamed, status: "withdrawn" }]);
    expect(withdrawn.published).toEqual([]);
    expect(withdrawn.redirects).toEqual([]);
  });
  it("rejects collisions, broken related links, impossible and future dates", () => {
    expect(() => publicationInventory([draft, { ...draft, id: "another" }])).toThrow(
      "Duplicate publication path",
    );
    expect(() =>
      publicationInventory([{ ...draft, status: "published", related: ["missing"] }]),
    ).toThrow("Unpublished");
    expect(() => publicationInventory([{ ...draft, published: "2026-02-30" }])).toThrow();
    expect(() =>
      publicationInventory([{ ...draft, status: "published", updated: "2099-01-01" }]),
    ).toThrow("Future");
    expect(() => publicationInventory([{ ...draft, updated: "2026-11-19" }])).toThrow("predates");
    expect(() =>
      publicationInventory([
        draft,
        { ...draft, id: "another", slug: "other", aliases: ["first-guide"] },
      ]),
    ).toThrow("Duplicate");
  });
  it("uses only authored CTA fields and rejects arbitrary destinations", () => {
    const entry = publicationInventory([draft]).entries[0];
    expect(productEntry("https://app.example.org/", entry)).toBe(
      "https://app.example.org/signup?utm_source=content&utm_medium=guide&utm_campaign=stable-id",
    );
    expect(() =>
      publicationInventory([{ ...draft, cta: { label: "X", target: "https://evil.org" } }]),
    ).toThrow();
  });
  it("validates local and remote cover metadata without changing the origin", () => {
    for (const image of ["/images/cover.png", "https://cdn.example.org/cover.png"]) {
      expect(
        publicationInventory([
          { ...draft, image, imageAlt: "An example", imageWidth: 1200, imageHeight: 630 },
        ]).entries[0].image,
      ).toBe(image);
    }
    for (const image of [
      "//evil.org/cover.png",
      "/../cover.png",
      "/%2e%2e/cover.png",
      "https://u:p@host.org/a.png",
      "http://host.org/a.png",
      "data:image/png;base64,abc",
    ]) {
      expect(() => publicationInventory([{ ...draft, image }])).toThrow();
    }
    expect(() =>
      publicationInventory([{ ...draft, image: "/cover.png", imageWidth: 1200 }]),
    ).toThrow("supplied together");
    expect(() => publicationInventory([{ ...draft, imageAlt: "Missing cover" }])).toThrow(
      "requires an image",
    );
  });
  it("validates production origins", () => {
    for (const value of [
      "http://example.org",
      "https://u:p@example.org",
      "https://example.org/path",
      "https://example.org?secret=1",
      "https://example.org/#fragment",
    ])
      expect(() => siteOrigin(value)).toThrow();
    expect(siteOrigin("https://content.example.org/")).toBe("https://content.example.org");
    expect(siteOrigin("http://localhost:4321")).toBe("http://localhost:4321");
  });
});
