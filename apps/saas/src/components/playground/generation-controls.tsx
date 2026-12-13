import { ArrowLeftRight, Loader2 } from "lucide-react";
import type { z } from "zod";
import { GenerationImageUpload } from "#/components/generation-image-upload";
import {
  inputLabel,
  inputMaxLength,
  PLAYGROUND_TABS,
  tabDescription,
} from "#/components/playground/playground-config";
import { Button } from "#/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "#/components/ui/card";
import { Label } from "#/components/ui/label";
import { CAPTION_STYLES, type CAPTION_STYLE_VALUES } from "#/lib/ai-caption";
import { EDIT_STYLES, IMAGE_MODELS, type EditStyle, type ImageModel } from "#/lib/ai-image";
import { SEARCH_PROVIDERS, type SearchProvider } from "#/lib/ai-search";
import { speechVoices, type speechVoiceSchema } from "#/lib/ai-speech";
import {
  TRANSLATION_LANGUAGES,
  type SourceLanguage,
  type TranslationLanguage,
} from "#/lib/ai-translation";
import type { GenerationRequest } from "#/server/api";

export interface GenerationControlsProps {
  kind: GenerationRequest["kind"];
  text: string;
  onTextChange: (next: string) => void;
  searchProvider: SearchProvider;
  onSearchProviderChange: (next: SearchProvider) => void;
  imageModel: ImageModel;
  onImageModelChange: (next: ImageModel) => void;
  editStyle: EditStyle;
  onEditStyleChange: (next: EditStyle) => void;
  captionStyle: (typeof CAPTION_STYLE_VALUES)[number];
  onCaptionStyleChange: (next: (typeof CAPTION_STYLE_VALUES)[number]) => void;
  fileId: string | null;
  onFileIdChange: (next: string | null) => void;
  sourceLang: SourceLanguage;
  onSourceLangChange: (next: SourceLanguage) => void;
  targetLang: TranslationLanguage;
  onTargetLangChange: (next: TranslationLanguage) => void;
  decisionModel: "clef" | "clef-flash";
  onDecisionModelChange: (next: "clef" | "clef-flash") => void;
  voice: z.infer<typeof speechVoiceSchema>;
  onVoiceChange: (next: z.infer<typeof speechVoiceSchema>) => void;
  aiEnabled: boolean;
  aiSearchEnabled: boolean;
  submitting: boolean;
  error: string | null;
  onClearError: () => void;
  onSubmit: () => void;
}

export function GenerationControls({
  kind,
  text,
  onTextChange,
  searchProvider,
  onSearchProviderChange,
  imageModel,
  onImageModelChange,
  editStyle,
  onEditStyleChange,
  captionStyle,
  onCaptionStyleChange,
  fileId,
  onFileIdChange,
  sourceLang,
  onSourceLangChange,
  targetLang,
  onTargetLangChange,
  decisionModel,
  onDecisionModelChange,
  voice,
  onVoiceChange,
  aiEnabled,
  aiSearchEnabled,
  submitting,
  error,
  onClearError,
  onSubmit,
}: GenerationControlsProps) {
  return (
    <Card className="glass-surface">
      <CardHeader>
        <CardTitle>{PLAYGROUND_TABS.find((tab) => tab.key === kind)?.label}</CardTitle>
        <CardDescription>{tabDescription(kind)}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {kind === "search" && (
          <div className="space-y-1.5">
            <Label htmlFor="search-provider">Search provider</Label>
            <select
              id="search-provider"
              value={searchProvider}
              onChange={(event) => onSearchProviderChange(event.target.value as SearchProvider)}
              className="select-control w-full"
            >
              {SEARCH_PROVIDERS.map((provider) => (
                <option key={provider} value={provider}>
                  {provider === "ceramic" ? "Ceramic" : provider === "exa" ? "Exa" : "Linkup"}
                </option>
              ))}
            </select>
            {!aiSearchEnabled && (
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
              onChange={(event) => onImageModelChange(event.target.value as ImageModel)}
              className="select-control w-full"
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
            <GenerationImageUpload key="edit" onChange={onFileIdChange} maxDimension={511} />
            <div className="space-y-1.5">
              <Label htmlFor="edit-style">Edit style</Label>
              <select
                id="edit-style"
                value={editStyle}
                onChange={(event) => onEditStyleChange(event.target.value as EditStyle)}
                className="select-control w-full"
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
            <GenerationImageUpload onChange={onFileIdChange} />
            <div className="space-y-1.5">
              <Label htmlFor="caption-style">Description style</Label>
              <select
                id="caption-style"
                value={captionStyle}
                onChange={(event) =>
                  onCaptionStyleChange(event.target.value as typeof captionStyle)
                }
                className="select-control w-full"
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
          <Label htmlFor="generation-input">{inputLabel(kind)}</Label>
          <textarea
            id="generation-input"
            value={text}
            onChange={(event) => onTextChange(event.target.value)}
            maxLength={inputMaxLength(kind)}
            rows={5}
            className="textarea-control"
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
                  onChange={(event) => onSourceLangChange(event.target.value as SourceLanguage)}
                  className="select-control w-full"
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
                  onChange={(event) =>
                    onTargetLangChange(event.target.value as TranslationLanguage)
                  }
                  className="select-control w-full"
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
                onSourceLangChange(targetLang);
                onTargetLangChange(sourceLang);
                onClearError();
              }}
            >
              <ArrowLeftRight className="h-4 w-4" />
              Swap languages
            </Button>
            <p className="text-xs text-ink-3">
              Choose a source language to enable swapping. Swap changes the language pair; it keeps
              your source text and saved results.
            </p>
            {sourceLang === targetLang && (
              <p role="alert" className="text-sm text-down">
                Choose different source and target languages.
              </p>
            )}
          </div>
        )}

        {kind === "decision" && (
          <div className="space-y-2">
            <Label htmlFor="decision-model">Decision model</Label>
            <select
              id="decision-model"
              value={decisionModel}
              onChange={(event) =>
                onDecisionModelChange(event.target.value as "clef" | "clef-flash")
              }
              className="select-control w-full"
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
                onTextChange(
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
              onChange={(event) => onVoiceChange(event.target.value as typeof voice)}
              className="select-control w-full"
            >
              {speechVoices.map((name) => (
                <option key={name} value={name}>
                  {name[0]!.toUpperCase() + name.slice(1)}
                </option>
              ))}
            </select>
            <p className="text-xs text-ink-3">
              English speech, up to 1,000 characters. Audio is saved in your files.
            </p>
          </div>
        )}

        {error && (
          <p role="alert" className="text-sm text-down">
            {error}
          </p>
        )}

        <Button
          variant="primary"
          onClick={onSubmit}
          disabled={
            !aiEnabled ||
            submitting ||
            (kind === "search" && !aiSearchEnabled) ||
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
  );
}
