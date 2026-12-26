import {
  AudioLines,
  ImageIcon,
  Languages,
  ListChecks,
  Megaphone,
  MessageSquare,
  Paintbrush,
  ScanEye,
  Search,
  Sparkles,
} from "lucide-react";
import type { GenerationRequest, GenerationTask } from "#/server/api";

export const PLAYGROUND_TABS = [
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

export const pendingTask = (task: GenerationTask) =>
  task.status === "queued" || task.status === "running";

export async function requestGenerationJson(path: string, init?: RequestInit) {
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

export function tabDescription(kind: GenerationRequest["kind"]): string {
  switch (kind) {
    case "search":
      return "Search the web and save up to five source links with snippets.";
    case "edit-image":
      return "Upload an image and describe your changes. The edited result is saved separately in your files.";
    case "caption":
      return "Describe an uploaded image, or create alt text. Review the output for accuracy.";
    case "image":
      return "Describe an image to create. The result is saved in your files.";
    case "taglines":
      return "Describe your product to create five distinct marketing taglines.";
    case "decision":
      return "Evaluate a support ticket for urgency, team and severity. Review the result before taking action.";
    case "speech":
      return "Turn short English text into saved audio. Choose a voice and listen when it is ready.";
    case "chat":
      return "Ask a question. Each request is independent.";
    case "summarize":
    case "translate":
      return "Paste source text to create a saved result.";
  }
}

export function inputLabel(kind: GenerationRequest["kind"]): string {
  switch (kind) {
    case "search":
      return "Search query";
    case "edit-image":
      return "Edit instructions";
    case "caption":
      return "Additional instructions (optional)";
    case "image":
      return "Image prompt";
    case "taglines":
      return "Product description";
    case "decision":
      return "Support ticket";
    case "speech":
      return "Text to speak";
    case "summarize":
    case "translate":
    case "chat":
      return "Source or question";
  }
}

export function inputMaxLength(kind: GenerationRequest["kind"]): number {
  if (kind === "search") return 1024;
  if (kind === "image" || kind === "edit-image" || kind === "speech" || kind === "caption")
    return 1000;
  if (kind === "taglines") return 2000;
  if (kind === "decision") return 4000;
  return 16000;
}
