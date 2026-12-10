/**
 * Single-file customization surface for your product's AI chat assistant.
 *
 * Edit `AI_ASSISTANT_PERSONAS` and `AI_STARTER_PROMPTS` when adopting Sextant
 * for your own SaaS domain (e.g. legal review, developer tools, SQL copilot,
 * or editorial writing) — both the client workbench and the server streaming
 * handler read from this shared module.
 */

export const CHAT_PERSONA_IDS = ["general", "architect", "product", "custom"] as const;
export type ChatPersonaId = (typeof CHAT_PERSONA_IDS)[number];

export interface AssistantPersona {
  id: ChatPersonaId;
  label: string;
  description: string;
  systemPrompt: string;
}

export const AI_CHAT_DEFAULTS = {
  temperature: 0.2,
  maxTokens: 1024,
  maxHistoryMessages: 24,
  maxSystemPromptLength: 2000,
} as const;

export const AI_ASSISTANT_PERSONAS: Record<Exclude<ChatPersonaId, "custom">, AssistantPersona> = {
  general: {
    id: "general",
    label: "General Assistant",
    description: "Balanced, concise answers for everyday product and engineering work.",
    systemPrompt:
      "You are a concise, accurate engineering and product assistant. Structure code and technical steps clearly in Markdown using the conversation history provided.",
  },
  architect: {
    id: "architect",
    label: "Systems & Code Reviewer",
    description: "Focuses on Cloudflare Workers, TypeScript, SQL invariants, and edge security.",
    systemPrompt:
      "You are a principal distributed-systems engineer specializing in Cloudflare Workers, TypeScript, D1/PostgreSQL transactions, and Web Crypto security. Give concrete code examples, call out edge cases, and avoid filler.",
  },
  product: {
    id: "product",
    label: "Product & Growth Strategist",
    description: "Helps draft positioning, onboarding flows, pricing tiers, and release notes.",
    systemPrompt:
      "You are a pragmatic SaaS product and growth advisor. Write crisp, high-signal copy, structured comparison points, and actionable launch checklists.",
  },
};

export interface StarterPromptItem {
  id: string;
  badge: string;
  title: string;
  prompt: string;
}

export const AI_STARTER_PROMPTS: readonly StarterPromptItem[] = [
  {
    id: "webhook-idempotency",
    badge: "Billing & SQL",
    title: "Design an idempotent webhook handler",
    prompt:
      "Show a concise TypeScript pattern for verifying a webhook signature with Web Crypto HMAC-SHA256 and preventing duplicate credit grants across retries.",
  },
  {
    id: "edge-caching",
    badge: "Cloudflare Edge",
    title: "KV cache invalidation strategy",
    prompt:
      "What is the cleanest way to cache tenant-scoped JSON responses in Cloudflare KV while avoiding stale reads right after a user updates their settings?",
  },
  {
    id: "launch-copy",
    badge: "Product Launch",
    title: "Draft a changelog release note",
    prompt:
      "Draft a crisp changelog entry announcing real-time multi-turn streaming chat, Creem Merchant-of-Record checkout, and localized Markdown articles.",
  },
  {
    id: "schema-review",
    badge: "Database",
    title: "Compare D1 vs. Hyperdrive PostgreSQL",
    prompt:
      "Compare Cloudflare D1 and Hyperdrive-pooled PostgreSQL for a multi-region B2C SaaS: latency, write throughput, migrations, and cost trade-offs.",
  },
] as const;

export function resolveAssistantSystemPrompt(
  persona: ChatPersonaId = "general",
  customSystemPrompt?: string,
): string {
  const trimmed = customSystemPrompt?.trim();
  if (persona === "custom" && trimmed) {
    return trimmed.slice(0, AI_CHAT_DEFAULTS.maxSystemPromptLength);
  }
  if (trimmed) {
    return trimmed.slice(0, AI_CHAT_DEFAULTS.maxSystemPromptLength);
  }
  const preset =
    persona !== "custom" ? AI_ASSISTANT_PERSONAS[persona] : AI_ASSISTANT_PERSONAS.general;
  return preset.systemPrompt;
}
