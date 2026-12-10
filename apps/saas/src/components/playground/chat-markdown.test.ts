import { expect, test } from "vitest";
import { parseChatMarkdown } from "./chat-markdown";

test("parseChatMarkdown extracts headings, lists, paragraphs, and unclosed streaming code fences", () => {
  const sample = [
    "## Edge Verification",
    "Here is the **HMAC-SHA256** flow:",
    "- Read raw request body",
    "- Compare digests in constant time",
    "```ts",
    "const valid = timingSafeEqual(a, b);",
  ].join("\n");

  const blocks = parseChatMarkdown(sample);
  expect(blocks).toEqual([
    { type: "heading", level: 2, text: "Edge Verification" },
    { type: "paragraph", text: "Here is the **HMAC-SHA256** flow:" },
    {
      type: "ul",
      items: ["Read raw request body", "Compare digests in constant time"],
    },
    { type: "code", lang: "ts", code: "const valid = timingSafeEqual(a, b);" },
  ]);
});
