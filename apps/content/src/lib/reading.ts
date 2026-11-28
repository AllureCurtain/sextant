import { parseFragment, serialize, type DefaultTreeAdapterMap } from "parse5";
import type { Publication } from "./publication";

type Node = DefaultTreeAdapterMap["node"];
type Element = DefaultTreeAdapterMap["element"];
export type Heading = { id: string; text: string; level: number };
export const typeLabels: Record<Publication["type"], string> = {
  tutorial: "Tutorial",
  "use-case": "Use case",
  comparison: "Comparison",
  "case-study": "Case study",
  topic: "Explainer",
  question: "Question",
};
export function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}
function children(node: Node): Node[] {
  return "childNodes" in node ? node.childNodes : [];
}
function plain(node: Node): string {
  if ("value" in node) return node.value;
  return children(node).map(plain).join("");
}
/** Input is reviewed local Markdown output or already-sanitized Ghost HTML. This is not a sanitizer. */
export function prepareReading(html: string) {
  const tree = parseFragment(html);
  const elements: Element[] = [];
  function visit(node: Node) {
    if ("tagName" in node) elements.push(node);
    children(node).forEach(visit);
  }
  visit(tree);
  const used = new Set(
    elements.flatMap((el) => el.attrs.filter((a) => a.name === "id").map((a) => a.value)),
  );
  const seen = new Set<string>();
  const headings: Heading[] = [];
  for (const el of elements) {
    if (!/^h[2-6]$/.test(el.tagName)) continue;
    const text = plain(el).replace(/\s+/g, " ").trim();
    if (!text) continue;
    let attr = el.attrs.find((a) => a.name === "id");
    if (!attr || seen.has(attr.value)) {
      const base = `section-${
        text
          .toLowerCase()
          .normalize("NFKC")
          .replace(/[^\p{L}\p{N}]+/gu, "-")
          .replace(/^-|-$/g, "") || "heading"
      }`;
      let id = base,
        suffix = 2;
      while (used.has(id)) id = `${base}-${suffix++}`;
      used.add(id);
      if (attr) attr.value = id;
      else {
        attr = { name: "id", value: id };
        el.attrs.push(attr);
      }
    }
    seen.add(attr.value);
    if (Number(el.tagName[1]) <= 3)
      headings.push({ id: attr.value, text, level: Number(el.tagName[1]) });
  }
  const words = plain(tree).trim().split(/\s+/).length;
  return { html: serialize(tree), headings, minutes: Math.max(1, Math.ceil(words / 220)) };
}
export function newestGuides(entries: Publication[]) {
  return [...entries].sort(
    (a, b) => b.published.localeCompare(a.published) || a.id.localeCompare(b.id),
  );
}
