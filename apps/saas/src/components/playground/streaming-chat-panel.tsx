import {
  Check,
  Copy,
  Download,
  Loader2,
  RefreshCw,
  RotateCcw,
  Send,
  SlidersHorizontal,
  Sparkles,
  Square,
} from "lucide-react";
import { useRef, useState } from "react";
import { ChatMarkdown } from "#/components/playground/chat-markdown";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { Label } from "#/components/ui/label";
import {
  AI_ASSISTANT_PERSONAS,
  AI_CHAT_DEFAULTS,
  AI_STARTER_PROMPTS,
  type ChatPersonaId,
} from "#/config/ai-assistant";
import { useT } from "#/lib/i18n";
import type { ChatStreamMessage } from "#/server/api";

export interface StreamingChatPanelProps {
  aiEnabled: boolean;
  onTurnSettled: () => void;
  onSwitchToQueueMode: () => void;
}

type AssistantTurnReceipt = {
  elapsedMs: number;
  persona: ChatPersonaId;
};

export function StreamingChatPanel({
  aiEnabled,
  onTurnSettled,
  onSwitchToQueueMode,
}: StreamingChatPanelProps) {
  const t = useT();
  const [messages, setMessages] = useState<ChatStreamMessage[]>([]);
  const [turnMeta, setTurnMeta] = useState<Map<number, AssistantTurnReceipt>>(() => new Map());
  const [draft, setDraft] = useState("");
  const [persona, setPersona] = useState<ChatPersonaId>("general");
  const [customSystemPrompt, setCustomSystemPrompt] = useState("");
  const [showInstructions, setShowInstructions] = useState(false);
  const [streamingText, setStreamingText] = useState("");
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const idempotencyRef = useRef<{ fingerprint: string; key: string } | null>(null);

  async function runStreamForHistory(
    nextHistory: ChatStreamMessage[],
    previousHistory: ChatStreamMessage[],
    previousMeta: Map<number, AssistantTurnReceipt>,
    fallbackDraft: string,
  ) {
    if (isStreaming || !aiEnabled) return;
    const trimmedSystem = customSystemPrompt.trim();
    const turnPersona = persona;
    const requestPayload = {
      messages: nextHistory,
      persona: turnPersona,
      ...(trimmedSystem ? { systemPrompt: trimmedSystem } : {}),
    };
    const fingerprint = JSON.stringify(requestPayload);
    if (idempotencyRef.current?.fingerprint !== fingerprint) {
      idempotencyRef.current = { fingerprint, key: crypto.randomUUID() };
    }

    const turnStart = performance.now();
    setMessages(nextHistory);
    setStreamingText("");
    setError(null);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;
    let collected = "";

    try {
      const response = await fetch("/api/ai/chat/stream", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyRef.current.key,
        },
        body: JSON.stringify(requestPayload),
        signal: controller.signal,
      });

      if (!response.ok || !response.body) {
        const body = (await response.json().catch(() => ({}))) as { error?: string };
        throw new Error(body.error ?? "Chat stream unavailable.");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let streamError: string | null = null;

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() ?? "";
        for (const rawBlock of blocks) {
          const line = rawBlock.trim();
          if (!line.startsWith("data:")) continue;
          const event = JSON.parse(line.slice(5).trim()) as {
            type?: string;
            text?: string;
            error?: string;
          };
          if (event.type === "delta" && typeof event.text === "string") {
            collected += event.text;
            setStreamingText(collected);
          } else if (event.type === "done" && typeof event.text === "string") {
            collected = event.text;
          } else if (event.type === "error") {
            streamError = event.error ?? "Generation could not complete.";
          }
        }
      }

      if (streamError) {
        setError(streamError);
        setMessages(previousHistory);
        setTurnMeta(previousMeta);
        if (fallbackDraft) setDraft(fallbackDraft);
        idempotencyRef.current = null;
      } else if (collected.trim()) {
        const elapsedMs = Math.max(0, performance.now() - turnStart);
        const assistantIndex = nextHistory.length;
        setMessages([...nextHistory, { role: "assistant", content: collected.trim() }]);
        setTurnMeta((prev) => {
          const next = new Map(prev);
          next.set(assistantIndex, { elapsedMs, persona: turnPersona });
          return next;
        });
        idempotencyRef.current = null;
      }
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") {
        if (collected.trim()) {
          const elapsedMs = Math.max(0, performance.now() - turnStart);
          const assistantIndex = nextHistory.length;
          setMessages([...nextHistory, { role: "assistant", content: collected.trim() }]);
          setTurnMeta((prev) => {
            const next = new Map(prev);
            next.set(assistantIndex, { elapsedMs, persona: turnPersona });
            return next;
          });
        }
      } else {
        setError(cause instanceof Error ? cause.message : "Could not complete chat turn.");
        setMessages(previousHistory);
        setTurnMeta(previousMeta);
        if (fallbackDraft) setDraft(fallbackDraft);
      }
      idempotencyRef.current = null;
    } finally {
      setStreamingText("");
      setIsStreaming(false);
      abortRef.current = null;
      onTurnSettled();
    }
  }

  async function sendTurn(overridePrompt?: string) {
    const prompt = (overridePrompt ?? draft).trim();
    if (!prompt || isStreaming || !aiEnabled) return;
    const previousHistory = messages;
    const previousMeta = new Map(turnMeta);
    const maxRetained = AI_CHAT_DEFAULTS.maxHistoryMessages - 2;
    const droppedCount = Math.max(0, messages.length - maxRetained);
    const nextHistory: ChatStreamMessage[] = [
      ...messages.slice(-maxRetained),
      { role: "user", content: prompt },
    ];
    if (droppedCount > 0) {
      const shifted = new Map<number, AssistantTurnReceipt>();
      for (const [idx, meta] of previousMeta.entries()) {
        const nextIdx = idx - droppedCount;
        if (nextIdx >= 0) shifted.set(nextIdx, meta);
      }
      setTurnMeta(shifted);
    }
    if (!overridePrompt) setDraft("");
    await runStreamForHistory(
      nextHistory,
      previousHistory,
      previousMeta,
      overridePrompt ? "" : prompt,
    );
  }

  async function regenerateLastReply() {
    if (isStreaming || !aiEnabled || messages.length === 0) return;
    const previousMeta = new Map(turnMeta);
    const last = messages.at(-1);
    const historyToReplay = last?.role === "assistant" ? messages.slice(0, -1) : [...messages];
    if (historyToReplay.at(-1)?.role !== "user") return;
    idempotencyRef.current = null;
    await runStreamForHistory(historyToReplay, messages, previousMeta, "");
  }

  function exportThreadMarkdown() {
    if (messages.length === 0) return;
    const md = [
      "# AI Workspace Conversation",
      "",
      ...messages.flatMap((msg) => [
        `## ${msg.role === "user" ? "User" : "Assistant"}`,
        "",
        msg.content,
        "",
      ]),
    ].join("\n");
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `conversation-${new Date().toISOString().slice(0, 10)}.md`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  function copyMessage(index: number, content: string) {
    void navigator.clipboard?.writeText(content);
    setCopiedIdx(index);
    window.setTimeout(() => setCopiedIdx(null), 1400);
  }

  function stopStreaming() {
    abortRef.current?.abort();
  }

  function clearConversation() {
    abortRef.current?.abort();
    setMessages([]);
    setTurnMeta(new Map());
    setStreamingText("");
    setError(null);
    idempotencyRef.current = null;
  }

  const canRegenerate =
    !isStreaming &&
    aiEnabled &&
    messages.length > 0 &&
    (messages.at(-1)?.role === "assistant" || messages.at(-1)?.role === "user");

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <CardTitle className="flex items-center gap-2">
            <span>{t("chat.title")}</span>
            <span className="rounded-md border border-coral-500/25 bg-coral-500/10 px-2 py-0.5 font-mono text-[11px] font-medium text-coral-600 dark:text-coral-500">
              SSE · Multi-turn
            </span>
          </CardTitle>
          <CardDescription className="mt-1">{t("chat.subtitle")}</CardDescription>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setShowInstructions((prev) => !prev)}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            {t("chat.personaLabel")}
          </Button>
          {messages.length > 0 && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={isStreaming}
              onClick={exportThreadMarkdown}
            >
              <Download className="h-3.5 w-3.5" />
              {t("chat.exportMd")}
            </Button>
          )}
          <Button type="button" variant="ghost" size="sm" onClick={onSwitchToQueueMode}>
            {t("chat.switchToQueue")}
          </Button>
          {messages.length > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isStreaming}
              onClick={clearConversation}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {t("chat.clearThread")}
            </Button>
          )}
        </div>
      </CardHeader>

      <CardContent className="space-y-4">
        {/* Persona & Custom System Instructions Drawer */}
        {showInstructions && (
          <div className="space-y-3 rounded-xl border border-border bg-panel-2/60 p-3.5">
            <div
              className="flex flex-wrap gap-1.5"
              role="group"
              aria-label={t("chat.personaLabel")}
            >
              {(
                [
                  AI_ASSISTANT_PERSONAS.general,
                  AI_ASSISTANT_PERSONAS.architect,
                  AI_ASSISTANT_PERSONAS.product,
                  {
                    id: "custom" as const,
                    label: "Custom Instructions",
                    description: "Supply your own domain-specific system prompt below.",
                  },
                ] as const
              ).map((option) => {
                const selected = persona === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setPersona(option.id)}
                    className={`cursor-pointer rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                      selected
                        ? "border border-ink-1 bg-ink-1 text-page shadow-xs"
                        : "border border-border bg-panel text-ink-2 hover:border-border-strong hover:text-ink-1"
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-ink-3">
              {persona === "custom"
                ? "Custom session system prompt active."
                : AI_ASSISTANT_PERSONAS[persona].description}
            </p>
            <div>
              <Label htmlFor="chat-custom-system" className="text-xs">
                {t("chat.customSystemLabel")}
              </Label>
              <textarea
                id="chat-custom-system"
                rows={2}
                maxLength={AI_CHAT_DEFAULTS.maxSystemPromptLength}
                value={customSystemPrompt}
                onChange={(event) => {
                  setCustomSystemPrompt(event.target.value);
                  if (event.target.value.trim() && persona !== "custom") {
                    setPersona("custom");
                  }
                }}
                placeholder={t("chat.customSystemPlaceholder")}
                className="mt-1.5 w-full rounded-xl border border-border-strong bg-panel px-3 py-2 text-xs leading-relaxed text-ink-1 placeholder:text-ink-3 focus:border-coral-500 focus:ring-2 focus:ring-coral-500/20 focus:outline-none"
              />
            </div>
          </div>
        )}

        {!aiEnabled && (
          <p className="rounded-xl border border-border bg-panel-2/60 px-3.5 py-2.5 text-xs leading-relaxed text-ink-2">
            {t("chat.localDevHint")}
          </p>
        )}

        {/* Message Thread or Starter Prompt Grid */}
        <div
          aria-live="polite"
          className="max-h-[30rem] min-h-[13rem] space-y-3 overflow-y-auto rounded-xl border border-border bg-panel-2/35 p-4"
        >
          {messages.length === 0 && !isStreaming ? (
            <div className="py-3">
              <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-ink-2">
                <Sparkles className="h-3.5 w-3.5 text-coral-500" />
                <span>{t("chat.starterHeading")}</span>
              </div>
              <div className="mt-3.5 grid gap-2.5 sm:grid-cols-2">
                {AI_STARTER_PROMPTS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      if (aiEnabled) {
                        void sendTurn(item.prompt);
                      } else {
                        setDraft(item.prompt);
                      }
                    }}
                    className="group cursor-pointer rounded-xl border border-border bg-panel p-3.5 text-left transition-[border-color,background-color,box-shadow] duration-150 hover:border-border-strong hover:shadow-xs"
                  >
                    <span className="font-mono text-[10px] font-semibold tracking-wider text-coral-600 uppercase dark:text-coral-500">
                      {item.badge}
                    </span>
                    <p className="mt-1 text-xs font-semibold text-ink-1 group-hover:text-coral-600 dark:group-hover:text-coral-500">
                      {item.title}
                    </p>
                    <p className="mt-1 line-clamp-2 text-[11px] leading-relaxed text-ink-3">
                      {item.prompt}
                    </p>
                  </button>
                ))}
              </div>
              <p className="mt-4 text-center text-xs text-ink-3">{t("chat.emptyHint")}</p>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const receipt = msg.role === "assistant" ? turnMeta.get(idx) : undefined;
              return (
                <div
                  key={`${idx}-${msg.role}`}
                  className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                      msg.role === "user"
                        ? "bg-ink-1 text-page"
                        : "border border-border bg-panel text-ink-1"
                    }`}
                  >
                    <div className="mb-1.5 flex items-center justify-between gap-3">
                      <span className="font-mono text-[10px] font-semibold tracking-wider uppercase opacity-70">
                        {msg.role === "user" ? t("chat.you") : t("chat.assistant")}
                      </span>
                      {msg.role === "assistant" && (
                        <button
                          type="button"
                          onClick={() => copyMessage(idx, msg.content)}
                          aria-label="Copy assistant response"
                          className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-ink-3 transition-colors hover:text-ink-1"
                        >
                          {copiedIdx === idx ? (
                            <>
                              <Check className="h-3 w-3 text-emerald-500" /> {t("chat.copied")}
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" /> {t("chat.copy")}
                            </>
                          )}
                        </button>
                      )}
                    </div>
                    {msg.role === "assistant" ? (
                      <>
                        <div className="select-text">
                          <ChatMarkdown
                            content={msg.content}
                            copyCodeLabel={t("chat.copyCode")}
                            copiedLabel={t("chat.copied")}
                          />
                        </div>
                        {receipt && (
                          <div className="mt-2 border-t border-border/60 pt-1.5 font-mono text-[11px] text-ink-3 tabular-nums">
                            1 credit · {(receipt.elapsedMs / 1000).toFixed(1)}s · {receipt.persona}
                          </div>
                        )}
                      </>
                    ) : (
                      <p className="whitespace-pre-wrap">{msg.content}</p>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {isStreaming && (
            <div className="flex justify-start">
              <div className="max-w-[88%] rounded-xl border border-coral-500/35 bg-panel px-4 py-3 text-sm leading-relaxed text-ink-1">
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="font-mono text-[10px] font-semibold tracking-wider text-coral-600 uppercase dark:text-coral-500">
                    {t("chat.assistant")}
                  </span>
                </div>
                <div className="select-text">
                  <ChatMarkdown
                    content={streamingText}
                    streaming
                    copyCodeLabel={t("chat.copyCode")}
                    copiedLabel={t("chat.copied")}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="space-y-2">
          <Label htmlFor="streaming-chat-input" className="sr-only">
            {t("chat.inputLabel")}
          </Label>
          <textarea
            id="streaming-chat-input"
            rows={3}
            maxLength={8000}
            value={draft}
            disabled={!aiEnabled || isStreaming}
            onChange={(event) => {
              setDraft(event.target.value);
              if (error) setError(null);
            }}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                void sendTurn();
              }
            }}
            placeholder={t("chat.placeholder")}
            className="w-full rounded-xl border border-border-strong bg-panel px-3.5 py-2.5 text-sm leading-relaxed text-ink-1 placeholder:text-ink-3 focus:border-coral-500 focus:ring-2 focus:ring-coral-500/20 focus:outline-none disabled:opacity-60"
          />

          <div className="flex flex-wrap items-center justify-between gap-3">
            {error ? (
              <p role="alert" className="text-sm text-down">
                {error}
              </p>
            ) : (
              <span className="font-mono text-xs text-ink-3 tabular-nums">
                {draft.length} / 8000 · {messages.length} / {AI_CHAT_DEFAULTS.maxHistoryMessages}{" "}
                turns
              </span>
            )}

            <div className="ml-auto flex shrink-0 items-center gap-2">
              {canRegenerate && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => void regenerateLastReply()}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {t("chat.regenerate")}
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={!isStreaming}
                aria-label={t("chat.stop")}
                onClick={stopStreaming}
                className={
                  isStreaming
                    ? "min-w-[5.25rem] border-border-strong text-ink-1 hover:border-down/50 hover:bg-down/10 hover:text-down"
                    : "min-w-[5.25rem] border-border bg-panel-2/40 text-ink-3"
                }
              >
                <Square className="h-3 w-3" />
                {t("chat.stop")}
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={!aiEnabled || isStreaming || !draft.trim()}
                onClick={() => void sendTurn()}
                className="min-w-[9.5rem] tabular-nums"
              >
                {isStreaming ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    {t("chat.streaming")}
                  </>
                ) : (
                  <>
                    <Send className="h-3.5 w-3.5" />
                    {t("chat.send")}
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
