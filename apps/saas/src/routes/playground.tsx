import { capabilities } from "@sextant/site-config";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { createFileRoute, notFound, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import type { z } from "zod";
import { AppShell } from "#/components/app-shell";
import { GenerationControls } from "#/components/playground/generation-controls";
import {
  pendingTask,
  PLAYGROUND_TABS,
  requestGenerationJson,
} from "#/components/playground/playground-config";
import { SavedResultsList } from "#/components/playground/saved-results-list";
import { StreamingChatPanel } from "#/components/playground/streaming-chat-panel";
import type { CAPTION_STYLE_VALUES } from "#/lib/ai-caption";
import type { EditStyle, ImageModel } from "#/lib/ai-image";
import type { SearchProvider } from "#/lib/ai-search";
import type { speechVoiceSchema } from "#/lib/ai-speech";
import type { SourceLanguage, TranslationLanguage } from "#/lib/ai-translation";
import { useAppConfig, useEntitlement } from "#/lib/api";
import { authClient } from "#/lib/auth-client";
import { privateQueryKey, useAccountId } from "#/lib/private-query";
import {
  generationRequestSchema,
  generationTaskSchema,
  type GenerationRequest,
  type GenerationTask,
} from "#/server/api";

export const Route = createFileRoute("/playground")({
  beforeLoad: () => {
    if (!capabilities.ai) throw notFound();
  },
  component: Playground,
});

function Playground() {
  const ownerId = useAccountId();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: session, isPending } = authClient.useSession();
  const { data: appConfig } = useAppConfig();
  const { data: entitlement } = useEntitlement();

  const [searchProvider, setSearchProvider] = useState<SearchProvider>("ceramic");
  const [kind, setKind] = useState<GenerationRequest["kind"]>("summarize");
  const [chatDeliveryMode, setChatDeliveryMode] = useState<"stream" | "queue">("stream");
  const [text, setText] = useState("");
  const [targetLang, setTargetLang] = useState<TranslationLanguage>("fr");
  const [sourceLang, setSourceLang] = useState<SourceLanguage>("auto");
  const [voice, setVoice] = useState<z.infer<typeof speechVoiceSchema>>("luna");
  const [decisionModel, setDecisionModel] = useState<"clef" | "clef-flash">("clef");
  const [imageModel, setImageModel] = useState<ImageModel>("schnell");
  const [editStyle, setEditStyle] = useState<EditStyle>("custom");
  const [fileId, setFileId] = useState<string | null>(null);
  const [captionStyle, setCaptionStyle] = useState<(typeof CAPTION_STYLE_VALUES)[number]>("brief");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const submission = useRef<{ fingerprint: string; key: string } | null>(null);

  const tasks = useQuery({
    queryKey: privateQueryKey("generation-tasks", ownerId),
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId),
    queryFn: async ({ signal }) =>
      generationTaskSchema.array().parse(await requestGenerationJson("/api/ai/tasks", { signal })),
    refetchInterval: (query) => (query.state.data?.some(pendingTask) ? 3000 : false),
    retry: 1,
  });

  useEffect(() => {
    if (!isPending && !session) void navigate({ to: "/login" });
  }, [isPending, session, navigate]);

  useEffect(() => {
    if (tasks.data) {
      void queryClient.invalidateQueries({ queryKey: ["entitlement"] });
      void queryClient.invalidateQueries({ queryKey: ["usage-events"] });
    }
  }, [tasks.data, queryClient]);

  async function deleteTask(id: string) {
    if (!session || deletingId) return;
    setDeletingId(id);
    setDeleteError(null);
    try {
      await requestGenerationJson(`/api/ai/tasks/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      queryClient.setQueryData<GenerationTask[]>(
        privateQueryKey("generation-tasks", ownerId),
        (rows = []) => rows.filter((row) => row.id !== id),
      );
    } catch (cause) {
      setDeleteError(cause instanceof Error ? cause.message : "Could not remove saved result.");
    } finally {
      setDeletingId(null);
    }
  }

  async function submit() {
    if (
      (kind !== "caption" && !text.trim()) ||
      ((kind === "caption" || kind === "edit-image") && !fileId) ||
      submitting ||
      !session
    )
      return;
    const input: GenerationRequest = {
      kind,
      text: text.trim() || "Describe this image.",
      ...(kind === "caption" && fileId ? { fileId, captionStyle } : {}),
      ...(kind === "image" ? { imageModel } : {}),
      ...(kind === "edit-image" && fileId
        ? {
            fileId,
            editStyle,
            imageModel: imageModel === "schnell" ? "klein-4b" : imageModel,
          }
        : {}),
      ...(kind === "search" ? { searchProvider } : {}),
      ...(kind === "translate" ? { targetLang, sourceLang } : {}),
      ...(kind === "decision" ? { decisionModel } : {}),
      ...(kind === "speech" ? { voice } : {}),
    };
    const parsed = generationRequestSchema.safeParse(input);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Review your input.");
      return;
    }
    const fingerprint = JSON.stringify({ user: session.user.id, input });
    if (submission.current?.fingerprint !== fingerprint)
      submission.current = { fingerprint, key: crypto.randomUUID() };
    setSubmitting(true);
    setError(null);
    try {
      const task = generationTaskSchema.parse(
        await requestGenerationJson("/api/ai/tasks", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": submission.current.key,
          },
          body: JSON.stringify(input),
        }),
      );
      queryClient.setQueryData<GenerationTask[]>(
        privateQueryKey("generation-tasks", ownerId),
        (rows = []) => [task, ...rows.filter((row) => row.id !== task.id)],
      );
      await tasks.refetch();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Request failed. Retrying uses the same request.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  if (isPending || !session)
    return <main className="mx-auto max-w-3xl px-4 py-24 text-center text-ink-3">Loading…</main>;
  const credits = entitlement?.credits ?? 0;

  return (
    <AppShell active="playground" title="AI Playground" email={session.user.email}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-ink-3">
          Reserve 1 credit per task. Failed tasks return the credit. Results survive refresh.
        </p>
        <span className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-border bg-panel px-2.5 py-1 font-mono text-xs font-medium text-ink-1 tabular-nums">
          <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-coral-500" />
          {credits} credits available
        </span>
      </div>

      <div
        className="mb-5 flex flex-wrap gap-1 rounded-lg border border-border bg-panel-2 p-1"
        aria-label="Generation type"
      >
        {PLAYGROUND_TABS.map((tab) => {
          const active = kind === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              aria-pressed={active}
              onClick={() => {
                if (tab.key !== kind) setFileId(null);
                if (tab.key === "chat") setChatDeliveryMode("stream");
                setKind(tab.key);
                setError(null);
              }}
              className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-[background-color,color,box-shadow] duration-150 ${
                active
                  ? "bg-panel text-ink-1 shadow-xs ring-1 ring-border"
                  : "text-ink-3 hover:text-ink-1"
              }`}
            >
              <tab.icon className={`h-3.5 w-3.5 shrink-0 ${active ? "text-coral-500" : ""}`} />
              {tab.label}
            </button>
          );
        })}
      </div>

      {!appConfig?.ai && (
        <p
          role="status"
          className="mb-5 rounded-xl border border-border bg-panel-2/60 px-4 py-3 text-sm text-ink-2"
        >
          AI is unavailable. The site owner needs to configure an inference provider.
        </p>
      )}

      {kind === "chat" && chatDeliveryMode === "stream" ? (
        <StreamingChatPanel
          key={ownerId ?? "guest"}
          aiEnabled={Boolean(appConfig?.ai)}
          onTurnSettled={() => {
            void tasks.refetch();
            void queryClient.invalidateQueries({ queryKey: ["entitlement"] });
            void queryClient.invalidateQueries({ queryKey: ["usage-events"] });
          }}
          onSwitchToQueueMode={() => setChatDeliveryMode("queue")}
        />
      ) : (
        <>
          {kind === "chat" && (
            <div className="mb-3 flex justify-end">
              <button
                type="button"
                onClick={() => setChatDeliveryMode("stream")}
                className="cursor-pointer text-xs font-semibold text-ink-2 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-ink-1"
              >
                Switch to live multi-turn streaming chat
              </button>
            </div>
          )}
          <GenerationControls
            kind={kind}
            text={text}
            onTextChange={setText}
            searchProvider={searchProvider}
            onSearchProviderChange={setSearchProvider}
            imageModel={imageModel}
            onImageModelChange={setImageModel}
            editStyle={editStyle}
            onEditStyleChange={setEditStyle}
            captionStyle={captionStyle}
            onCaptionStyleChange={setCaptionStyle}
            fileId={fileId}
            onFileIdChange={setFileId}
            sourceLang={sourceLang}
            onSourceLangChange={setSourceLang}
            targetLang={targetLang}
            onTargetLangChange={setTargetLang}
            decisionModel={decisionModel}
            onDecisionModelChange={setDecisionModel}
            voice={voice}
            onVoiceChange={setVoice}
            aiEnabled={Boolean(appConfig?.ai)}
            aiSearchEnabled={Boolean(appConfig?.aiSearch)}
            submitting={submitting}
            error={error}
            onClearError={() => setError(null)}
            onSubmit={() => void submit()}
          />
        </>
      )}

      <SavedResultsList
        tasks={tasks.data}
        isPending={tasks.isPending}
        hasError={Boolean(tasks.error)}
        deletingId={deletingId}
        deleteError={deleteError}
        onDeleteTask={(id) => void deleteTask(id)}
        onRetryLoad={() => void tasks.refetch()}
        onPrepareNewAttempt={() => {
          submission.current = null;
          setError(null);
        }}
      />
    </AppShell>
  );
}
