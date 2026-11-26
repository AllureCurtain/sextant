import { capabilities } from "@sextant/site-config";
import { privateQueryKey, useAccountId } from "#/lib/private-query";
import { notFound, createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import {
  ImageIcon,
  Languages,
  Loader2,
  MessageSquare,
  Sparkles,
  ListChecks,
  Megaphone,
  AudioLines,
  ScanEye,
  Paintbrush,
  Search,
  ArrowLeftRight,
} from "lucide-react";
import { authClient } from "#/lib/auth-client";
import { SEARCH_PROVIDERS, type SearchProvider } from "#/lib/ai-search";
import { useAppConfig, useEntitlement } from "#/lib/api";
import { AppShell } from "#/components/app-shell";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { speechVoices, type speechVoiceSchema } from "#/lib/ai-speech";
import type { z } from "zod";
import { Label } from "#/components/ui/label";
import { CAPTION_STYLES, type CAPTION_STYLE_VALUES } from "#/lib/ai-caption";
import { IMAGE_MODELS, EDIT_STYLES, type ImageModel, type EditStyle } from "#/lib/ai-image";
import { GenerationImageUpload } from "#/components/generation-image-upload";
import {
  TRANSLATION_LANGUAGES,
  type TranslationLanguage,
  type SourceLanguage,
} from "#/lib/ai-translation";
import { GenerationResult } from "#/components/generation-result";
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
const TABS = [
  { key: "summarize", label: "Summarize", icon: Sparkles },
  { key: "translate", label: "Translate", icon: Languages },
  { key: "chat", label: "Ask AI", icon: MessageSquare },
  { key: "image", label: "Image", icon: ImageIcon },
  { key: "taglines", label: "Taglines", icon: Megaphone },
  { key: "decision", label: "Decision", icon: ListChecks },
  { key: "speech", label: "Speech", icon: AudioLines },
  { key: "caption", label: "Caption", icon: ScanEye },
  { key: "edit-image", label: "Edit image", icon: Paintbrush },
  { key: "search", label: "Search", icon: Search },
] as const;
const pending = (task: GenerationTask) => task.status === "queued" || task.status === "running";

async function request(path: string, init?: RequestInit) {
  const response = await fetch(path, init);
  const data = await response.json();
  const message =
    data !== null && typeof data === "object" && "error" in data && typeof data.error === "string"
      ? data.error
      : "Request failed. Please retry.";
  if (!response.ok)
    throw new Error(
      response.status === 402
        ? "Insufficient credits. Add credits to generate again."
        : response.status === 429
          ? "Capacity reached. Please wait before trying again."
          : message,
    );
  return data;
}
function Playground() {
  const ownerId = useAccountId();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: session, isPending } = authClient.useSession();
  const { data: appConfig } = useAppConfig();
  const [searchProvider, setSearchProvider] = useState<SearchProvider>("ceramic");
  const { data: entitlement } = useEntitlement();
  const [kind, setKind] = useState<GenerationRequest["kind"]>("summarize");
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
  const submission = useRef<{ fingerprint: string; key: string } | null>(null);
  const tasks = useQuery({
    queryKey: privateQueryKey("generation-tasks", ownerId),
    meta: { private: true, ownerId },
    enabled: Boolean(ownerId),
    queryFn: async ({ signal }) =>
      generationTaskSchema.array().parse(await request("/api/ai/tasks", { signal })),
    refetchInterval: (query) => (query.state.data?.some(pending) ? 3000 : false),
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
      ...(kind === "caption" ? { fileId: fileId!, captionStyle } : {}),
      ...(kind === "image" ? { imageModel } : {}),
      ...(kind === "edit-image"
        ? {
            fileId: fileId!,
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
        await request("/api/ai/tasks", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": submission.current.key,
          },
          body: JSON.stringify(input),
        }),
      );
      queryClient.setQueryData<GenerationTask[]>(
        ["generation-tasks", session.user.id],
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
      <div className="mb-4 flex items-center justify-between gap-4">
        <p className="text-sm text-ink-3">
          Reserve 1 credit per task. Failed tasks return the credit. Results survive refresh.
        </p>
        <span className="shrink-0 rounded-full border border-border bg-panel px-3 py-1 text-xs font-medium text-ink-2 tabular-nums">
          {credits} credits available
        </span>
      </div>
      <div
        className="mb-4 flex flex-wrap gap-1 rounded-lg border border-border bg-panel-2 p-1"
        aria-label="Generation type"
      >
        {TABS.map((tab) => (
          <button
            key={tab.key}
            aria-pressed={kind === tab.key}
            onClick={() => {
              if (tab.key !== kind) setFileId(null);
              setKind(tab.key);
              setError(null);
            }}
            className={`flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-sm font-medium ${kind === tab.key ? "bg-panel text-ink-1 shadow-xs" : "text-ink-3 hover:text-ink-1"}`}
          >
            <tab.icon className="h-4 w-4" />
            {tab.label}
          </button>
        ))}
      </div>
      {!appConfig?.ai && (
        <p role="status" className="mb-4 text-sm text-ink-3">
          AI is unavailable. The site owner needs to configure an inference provider.
        </p>
      )}
      <Card>
        <CardHeader>
          <CardTitle>{TABS.find((tab) => tab.key === kind)?.label}</CardTitle>
          <CardDescription>
            {kind === "search"
              ? "Search the web and save up to five source links with snippets."
              : kind === "edit-image"
                ? "Upload an image and describe your changes. The edited result is saved separately in your files."
                : kind === "caption"
                  ? "Describe an uploaded image, or create alt text. Review the output for accuracy."
                  : kind === "image"
                    ? "Describe an image to create. The result is saved in your files."
                    : kind === "taglines"
                      ? "Describe your product to create five distinct marketing taglines."
                      : kind === "decision"
                        ? "Evaluate a support ticket for urgency, team and severity. Review the result before taking action."
                        : kind === "speech"
                          ? "Turn short English text into saved audio. Choose a voice and listen when it is ready."
                          : kind === "chat"
                            ? "Ask a question. Each request is independent."
                            : "Paste source text to create a saved result."}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {kind === "search" && (
            <div className="space-y-1.5">
              <Label htmlFor="search-provider">Search provider</Label>
              <select
                id="search-provider"
                value={searchProvider}
                onChange={(event) => setSearchProvider(event.target.value as SearchProvider)}
                className="h-10 w-full rounded-lg border border-border-strong bg-panel px-3 text-sm"
              >
                {SEARCH_PROVIDERS.map((provider) => (
                  <option key={provider} value={provider}>
                    {provider === "ceramic" ? "Ceramic" : provider === "exa" ? "Exa" : "Linkup"}
                  </option>
                ))}
              </select>
              {!appConfig?.aiSearch && (
                <p role="status" className="text-sm text-ink-3">
                  Web search is unavailable. The site owner needs to configure an AI Gateway with
                  search access.
                </p>
              )}
            </div>
          )}

          {(kind === "image" || kind === "edit-image") && (
            <div className="space-y-1.5">
              <Label htmlFor="image-model">Image model</Label>
              <select
                id="image-model"
                value={kind === "edit-image" && imageModel === "schnell" ? "klein-4b" : imageModel}
                onChange={(event) => setImageModel(event.target.value as ImageModel)}
                className="h-10 w-full rounded-lg border border-border-strong bg-panel px-3 text-sm"
              >
                {IMAGE_MODELS.filter(([key]) => kind !== "edit-image" || key !== "schnell").map(
                  ([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ),
                )}
              </select>
            </div>
          )}
          {kind === "edit-image" && (
            <>
              <GenerationImageUpload key="edit" onChange={setFileId} maxDimension={511} />
              <div className="space-y-1.5">
                <Label htmlFor="edit-style">Edit style</Label>
                <select
                  id="edit-style"
                  value={editStyle}
                  onChange={(event) => setEditStyle(event.target.value as EditStyle)}
                  className="h-10 w-full rounded-lg border border-border-strong bg-panel px-3 text-sm"
                >
                  {EDIT_STYLES.map(([key, label]) => (
                    <option key={key} value={key}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
          {kind === "caption" && (
            <>
              <GenerationImageUpload onChange={setFileId} />
              <div className="space-y-1.5">
                <Label htmlFor="caption-style">Description style</Label>
                <select
                  id="caption-style"
                  value={captionStyle}
                  onChange={(event) => setCaptionStyle(event.target.value as typeof captionStyle)}
                  className="h-10 w-full rounded-lg border border-border-strong bg-panel px-3 text-sm"
                >
                  {CAPTION_STYLES.map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}
          <div className="space-y-1.5">
            <Label htmlFor="generation-input">
              {kind === "search"
                ? "Search query"
                : kind === "edit-image"
                  ? "Edit instructions"
                  : kind === "caption"
                    ? "Additional instructions (optional)"
                    : kind === "image"
                      ? "Image prompt"
                      : kind === "taglines"
                        ? "Product description"
                        : kind === "decision"
                          ? "Support ticket"
                          : kind === "speech"
                            ? "Text to speak"
                            : "Source or question"}
            </Label>
            <textarea
              id="generation-input"
              value={text}
              onChange={(event) => setText(event.target.value)}
              maxLength={
                kind === "search"
                  ? 1024
                  : kind === "image" ||
                      kind === "edit-image" ||
                      kind === "speech" ||
                      kind === "caption"
                    ? 1000
                    : kind === "taglines"
                      ? 2000
                      : kind === "decision"
                        ? 4000
                        : 16000
              }
              rows={5}
              className="w-full rounded-lg border border-border-strong bg-panel px-3 py-2 text-sm text-ink-1 focus-visible:outline-accent-500"
              placeholder={
                kind === "image"
                  ? "A sailboat on calm water at golden hour…"
                  : "Paste your text here…"
              }
            />
          </div>
          {kind === "translate" && (
            <div className="space-y-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="generation-source-language">Source language</Label>
                  <select
                    id="generation-source-language"
                    value={sourceLang}
                    onChange={(event) => setSourceLang(event.target.value as SourceLanguage)}
                    className="h-10 w-full rounded-lg border border-border-strong bg-panel px-3 text-sm"
                  >
                    <option value="auto">Auto-detect</option>
                    {TRANSLATION_LANGUAGES.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="generation-language">Target language</Label>
                  <select
                    id="generation-language"
                    value={targetLang}
                    onChange={(event) => setTargetLang(event.target.value as TranslationLanguage)}
                    className="h-10 w-full rounded-lg border border-border-strong bg-panel px-3 text-sm"
                  >
                    {TRANSLATION_LANGUAGES.map(([value, label]) => (
                      <option key={value} value={value}>
                        {label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <Button
                variant="outline"
                disabled={sourceLang === "auto"}
                onClick={() => {
                  if (sourceLang === "auto") return;
                  setSourceLang(targetLang);
                  setTargetLang(sourceLang);
                  setError(null);
                }}
              >
                <ArrowLeftRight className="h-4 w-4" />
                Swap languages
              </Button>
              <p className="text-xs text-ink-3">
                Choose a source language to enable swapping. Swap changes the language pair; it
                keeps your source text and saved results.
              </p>
              {sourceLang === targetLang && (
                <p role="alert" className="text-sm text-red-700">
                  Choose different source and target languages.
                </p>
              )}
            </div>
          )}
          {kind === "decision" && (
            <div className="space-y-1.5">
              <Label htmlFor="decision-model">Decision model</Label>
              <select
                id="decision-model"
                value={decisionModel}
                onChange={(event) => setDecisionModel(event.target.value as "clef" | "clef-flash")}
                className="h-10 w-full rounded-lg border border-border-strong bg-panel px-3 text-sm"
              >
                <option value="clef">Clef</option>
                <option value="clef-flash">Clef Flash</option>
              </select>
              <p className="text-xs text-ink-3">
                Enter 10–4000 characters. No support action is performed automatically.
              </p>
              <Button
                variant="outline"
                onClick={() =>
                  setText(
                    "Checkout has failed for every customer for the past hour. Our team cannot complete any orders and needs help restoring service.",
                  )
                }
              >
                Load sample ticket
              </Button>
            </div>
          )}
          {kind === "speech" && (
            <div className="space-y-1.5">
              <Label htmlFor="speech-voice">Voice</Label>
              <select
                id="speech-voice"
                value={voice}
                onChange={(event) => setVoice(event.target.value as typeof voice)}
                className="h-10 w-full rounded-lg border border-border-strong bg-panel px-3 text-sm"
              >
                {speechVoices.map((name) => (
                  <option key={name} value={name}>
                    {name[0].toUpperCase() + name.slice(1)}
                  </option>
                ))}
              </select>
              <p className="text-xs text-ink-3">
                English speech, up to 1,000 characters. Audio is saved in your files.
              </p>
            </div>
          )}
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <Button
            variant="primary"
            onClick={() => void submit()}
            disabled={
              !appConfig?.ai ||
              submitting ||
              (kind === "search" && !appConfig?.aiSearch) ||
              (kind === "caption"
                ? !fileId
                : kind === "edit-image"
                  ? !fileId || !text.trim()
                  : !text.trim()) ||
              (kind === "translate" && sourceLang === targetLang)
            }
          >
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            {submitting ? "Submitting…" : "Generate · 1 credit"}
          </Button>
          <p className="text-xs text-ink-3">
            Up to three active tasks. Repeating the same submission returns its saved result; change
            your input to create another. Review generated images before publishing.
          </p>
        </CardContent>
      </Card>
      <section className="mt-8 space-y-4" aria-label="Saved results" aria-live="polite">
        <h2 className="text-lg font-semibold text-ink-1">Saved results</h2>
        {tasks.isPending && <p className="text-sm text-ink-3">Loading results…</p>}
        {tasks.error && (
          <p role="alert" className="text-sm text-red-700">
            Could not load results.{" "}
            <button onClick={() => void tasks.refetch()} className="underline">
              Retry
            </button>
          </p>
        )}
        {tasks.data?.length === 0 && (
          <p className="text-sm text-ink-3">Your first result will appear here.</p>
        )}
        {tasks.data?.map((task) => (
          <Card key={task.id}>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                {pending(task) && <Loader2 className="h-4 w-4 animate-spin" />}
                {task.kind} · {task.status}
              </CardTitle>
              <CardDescription>{new Date(task.createdAt).toLocaleString()}</CardDescription>
            </CardHeader>
            <CardContent>
              {pending(task) && (
                <p className="text-sm text-ink-3">
                  Your task is saved. You can leave this page and return later.
                </p>
              )}
              {task.status === "failed" && (
                <p className="text-sm text-ink-3">
                  {task.error === "search_payment_required"
                    ? "Search needs provider access. Ask the site owner to configure gateway credits or a provider key."
                    : "Generation could not complete."}{" "}
                  Your reserved credit has been returned.{" "}
                  <button
                    className="underline"
                    onClick={() => {
                      submission.current = null;
                      setError(null);
                    }}
                  >
                    Prepare a new attempt
                  </button>
                </p>
              )}
              <GenerationResult task={task} />
            </CardContent>
          </Card>
        ))}
      </section>
    </AppShell>
  );
}
