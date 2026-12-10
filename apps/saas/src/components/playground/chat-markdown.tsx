import { Check, Copy } from "lucide-react";
import { useState, type ReactNode } from "react";

/**
 * Pure React, zero-XSS Markdown block parser and renderer for AI assistant
 * turns (supports fenced code blocks — including unclosed fences during live
 * token streaming — headings, bullet/ordered lists, blockquotes, bold, italic,
 * and inline code without `dangerouslySetInnerHTML`).
 */

export type ChatBlock =
  | { type: "code"; lang: string; code: string }
  | { type: "heading"; level: 1 | 2 | 3; text: string }
  | { type: "ul"; items: string[] }
  | { type: "ol"; items: string[] }
  | { type: "quote"; text: string }
  | { type: "paragraph"; text: string };

export function parseChatMarkdown(source: string): ChatBlock[] {
  const normalized = source.replace(/\r\n/g, "\n");
  const lines = normalized.split("\n");
  const blocks: ChatBlock[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lines[index]!;

    // Fenced code block (handles live unclosed stream cleanly)
    const fenceMatch = line.match(/^```([A-Za-z0-9_+-]*)\s*$/);
    if (fenceMatch) {
      const lang = fenceMatch[1] || "code";
      const codeLines: string[] = [];
      index += 1;
      while (index < lines.length && !/^```\s*$/.test(lines[index]!)) {
        codeLines.push(lines[index]!);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ type: "code", lang, code: codeLines.join("\n") });
      continue;
    }

    if (!line.trim()) {
      index += 1;
      continue;
    }

    // Heading (#, ##, ###)
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(3, headingMatch[1]!.length) as 1 | 2 | 3;
      blocks.push({ type: "heading", level, text: headingMatch[2]!.trim() });
      index += 1;
      continue;
    }

    // Unordered list (- or *)
    if (/^\s*[-*]\s+.+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*[-*]\s+.+/.test(lines[index]!)) {
        items.push(lines[index]!.replace(/^\s*[-*]\s+/, "").trim());
        index += 1;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    // Ordered list (1. 2.)
    if (/^\s*\d+\.\s+.+/.test(line)) {
      const items: string[] = [];
      while (index < lines.length && /^\s*\d+\.\s+.+/.test(lines[index]!)) {
        items.push(lines[index]!.replace(/^\s*\d+\.\s+/, "").trim());
        index += 1;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    // Blockquote (> ...)
    if (/^>\s*/.test(line)) {
      const quoteLines: string[] = [];
      while (index < lines.length && /^>\s*/.test(lines[index]!)) {
        quoteLines.push(lines[index]!.replace(/^>\s*/, ""));
        index += 1;
      }
      blocks.push({ type: "quote", text: quoteLines.join("\n").trim() });
      continue;
    }

    // Paragraph (coalesce consecutive plain lines)
    const paraLines: string[] = [];
    while (
      index < lines.length &&
      lines[index]!.trim() &&
      !/^```/.test(lines[index]!) &&
      !/^#{1,3}\s+/.test(lines[index]!) &&
      !/^\s*[-*]\s+/.test(lines[index]!) &&
      !/^\s*\d+\.\s+/.test(lines[index]!) &&
      !/^>\s*/.test(lines[index]!)
    ) {
      paraLines.push(lines[index]!);
      index += 1;
    }
    blocks.push({ type: "paragraph", text: paraLines.join("\n") });
  }

  return blocks;
}

function renderInlineTokens(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={`c-${key++}`}
          className="rounded-md border border-border bg-page/80 px-1.5 py-0.5 font-mono text-[12px] text-ink-1"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={`b-${key++}`} className="font-semibold text-ink-1">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith("*") && token.endsWith("*")) {
      nodes.push(
        <em key={`i-${key++}`} className="italic">
          {token.slice(1, -1)}
        </em>,
      );
    }
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function CodeBlockCard({
  lang,
  code,
  copyLabel,
  copiedLabel,
}: {
  lang: string;
  code: string;
  copyLabel: string;
  copiedLabel: string;
}) {
  const [copied, setCopied] = useState(false);

  function handleCopy() {
    void navigator.clipboard?.writeText(code);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="my-2.5 overflow-hidden rounded-xl border border-zinc-800 bg-[#0c0c0e] text-zinc-100">
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-3.5 py-1.5 text-[11px]">
        <span className="font-mono tracking-wide text-zinc-400 uppercase">{lang}</span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 font-medium text-zinc-300 transition-colors hover:bg-white/10 hover:text-white"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-400" />
              {copiedLabel}
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              {copyLabel}
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-relaxed text-zinc-100">
        <code>{code}</code>
      </pre>
    </div>
  );
}

export function ChatMarkdown({
  content,
  streaming = false,
  copyCodeLabel = "Copy code",
  copiedLabel = "Copied",
}: {
  content: string;
  streaming?: boolean;
  copyCodeLabel?: string;
  copiedLabel?: string;
}) {
  const blocks = parseChatMarkdown(content);

  if (blocks.length === 0 && streaming) {
    return (
      <span
        aria-hidden="true"
        className="inline-block h-4 w-1.5 animate-pulse rounded-xs bg-coral-500 align-middle"
      />
    );
  }

  return (
    <div className="space-y-2.5 text-sm leading-relaxed text-ink-1">
      {blocks.map((block, idx) => {
        const isLast = idx === blocks.length - 1;
        const cursor =
          streaming && isLast ? (
            <span
              aria-hidden="true"
              className="ml-1 inline-block h-4 w-1.5 animate-pulse rounded-xs bg-coral-500 align-middle"
            />
          ) : null;

        switch (block.type) {
          case "code":
            return (
              <div key={idx}>
                <CodeBlockCard
                  lang={block.lang}
                  code={block.code}
                  copyLabel={copyCodeLabel}
                  copiedLabel={copiedLabel}
                />
                {cursor}
              </div>
            );
          case "heading":
            return (
              <p
                key={idx}
                className={`display-type font-bold text-ink-1 ${
                  block.level === 1 ? "text-base" : "text-sm"
                }`}
              >
                {renderInlineTokens(block.text)}
                {cursor}
              </p>
            );
          case "ul":
            return (
              <ul key={idx} className="list-disc space-y-1 pl-5 text-ink-1">
                {block.items.map((item, i) => (
                  <li key={i}>
                    {renderInlineTokens(item)}
                    {i === block.items.length - 1 ? cursor : null}
                  </li>
                ))}
              </ul>
            );
          case "ol":
            return (
              <ol key={idx} className="list-decimal space-y-1 pl-5 text-ink-1">
                {block.items.map((item, i) => (
                  <li key={i}>
                    {renderInlineTokens(item)}
                    {i === block.items.length - 1 ? cursor : null}
                  </li>
                ))}
              </ol>
            );
          case "quote":
            return (
              <blockquote key={idx} className="border-l-2 border-coral-500 pl-3 text-ink-2 italic">
                {renderInlineTokens(block.text)}
                {cursor}
              </blockquote>
            );
          case "paragraph":
          default:
            return (
              <p key={idx} className="whitespace-pre-wrap">
                {renderInlineTokens(block.text)}
                {cursor}
              </p>
            );
        }
      })}
    </div>
  );
}
