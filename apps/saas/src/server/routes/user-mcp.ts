import { capabilities } from "@sextant/site-config";
import { bodyLimit } from "hono/body-limit";
import { z } from "zod";
import { planLimits } from "../../config/entitlements";
import { CAPTION_STYLE_VALUES } from "../../lib/ai-caption";
import { EDIT_STYLE_VALUES, IMAGE_MODEL_VALUES } from "../../lib/ai-image";
import { searchProviderSchema } from "../../lib/ai-search";
import { speechVoiceSchema } from "../../lib/ai-speech";
import { sourceLanguageSchema, translationLanguageSchema } from "../../lib/ai-translation";
import {
  creditLotsResponseSchema,
  filePageQuerySchema,
  generationKindSchema,
  generationRequestSchema,
  type UserApiScope,
} from "../api";
import { getStore } from "../data";
import { withDataContext } from "../data/context";
import { consumeCredits, getOrCreateEntitlement } from "../entitlements";
import { getEnv } from "../env";
import { FileError, fileQuota, listFilePage, uploadPolicy } from "../files";
import { searchAvailable } from "../generation-search";
import { generationAvailable, publicTask, submitGeneration } from "../generations";
import {
  notifyLater,
  track,
  verifyApiKeyDetails,
  type ApiApp,
  type VerifiedApiKey,
} from "../http-context";
import { listOrders, publicOrder } from "../payments/orders";

const sizeLimit = bodyLimit({
  maxSize: 16384,
  onError: (c) => c.json({ error: "request too large" }, 413),
});

const aiTaskCreateMcpInputSchema = z.strictObject({
  kind: generationKindSchema,
  text: z.string().trim().min(1).max(16000),
  voice: speechVoiceSchema.optional(),
  fileId: z.uuid().optional(),
  imageModel: z.enum(IMAGE_MODEL_VALUES).optional(),
  editStyle: z.enum(EDIT_STYLE_VALUES).optional(),
  captionStyle: z.enum(CAPTION_STYLE_VALUES).optional(),
  searchProvider: searchProviderSchema.optional(),
  decisionModel: z.enum(["clef", "clef-flash"]).optional(),
  targetLang: translationLanguageSchema.optional(),
  sourceLang: sourceLanguageSchema.optional(),
  idempotencyKey: z.uuid(),
});

function toStructuredObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return { result: value };
}

function toolOk(body: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(body) }],
    structuredContent: toStructuredObject(body),
  };
}

function toolError(message: string) {
  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
  };
}

function keyHasScope(
  key: VerifiedApiKey,
  required: UserApiScope | readonly UserApiScope[],
): boolean {
  if (key.scopes === null) return true;
  const list = Array.isArray(required) ? required : [required];
  return list.some((scope) => key.scopes!.includes(scope));
}

export function registerUserMcpRoutes(app: ApiApp): void {
  app.post("/api/mcp", sizeLimit, async (c) => {
    const origin = c.req.header("origin");
    if (origin !== undefined && origin !== getEnv().PUBLIC_SITE_URL) {
      return c.json({ error: "Invalid origin" }, 403);
    }

    const verified = await verifyApiKeyDetails(c.req.raw);
    if (!verified) {
      return c.json({ error: "User API key required" }, 401);
    }

    const { McpServer } = await import("@modelcontextprotocol/sdk/server/mcp.js");
    const { StreamableHTTPTransport } = await import("@hono/mcp");
    const server = new McpServer({ name: "sextant-user", version: "1.0.0" });

    const hasScope = (required: UserApiScope | readonly UserApiScope[]) =>
      keyHasScope(verified, required);

    // An SSE response can outlive the HTTP handler and its PostgreSQL pool.
    const revalidateUserKey = async (): Promise<VerifiedApiKey | null> => {
      const current = await verifyApiKeyDetails(c.req.raw);
      if (!current || current.keyId !== verified.keyId) {
        return null;
      }
      return current;
    };

    if (hasScope(["read", "credits", "ai", "files"])) {
      server.registerTool(
        "account_entitlement",
        {
          description: "Read the authenticated user's plan, limits, credit balance, and debt.",
          inputSchema: z.strictObject({}),
          annotations: { readOnlyHint: true },
        },
        async () => {
          try {
            const result = await withDataContext(async () => {
              const current = await revalidateUserKey();
              if (!current || !keyHasScope(current, ["read", "credits", "ai", "files"])) {
                return null;
              }
              const row = await getOrCreateEntitlement(current.userId);
              const limits = planLimits(row);
              const quota = fileQuota(getEnv());
              return {
                limits: {
                  ...limits,
                  storageBytes: Math.min(limits.storageBytes, quota.bytes),
                  storageFiles: Math.min(limits.storageFiles, quota.files),
                },
                plan: row.plan,
                status: row.status,
                credits: row.credits,
                creditDebt: row.creditDebt,
                stripeCustomerId: row.stripeCustomerId,
              };
            });
            return result ? toolOk(result) : toolError("Unauthorized");
          } catch {
            return toolError("Entitlement unavailable");
          }
        },
      );
    }

    if (capabilities.credits && hasScope(["read", "credits"])) {
      server.registerTool(
        "credits_lots",
        {
          description: "List active and historical credit lots and current balance.",
          inputSchema: z.strictObject({}),
          annotations: { readOnlyHint: true },
        },
        async () => {
          try {
            const result = await withDataContext(async () => {
              const current = await revalidateUserKey();
              if (!current || !keyHasScope(current, ["read", "credits"])) return null;
              const store = getStore();
              const entitlement = await store.credits.ensure(current.userId);
              const lots = await store.credits.lots(current.userId);
              return creditLotsResponseSchema.parse({
                credits: entitlement.credits,
                creditDebt: entitlement.creditDebt,
                lots,
              });
            });
            return result ? toolOk(result) : toolError("Unauthorized");
          } catch {
            return toolError("Credit lots unavailable");
          }
        },
      );
    }

    if (capabilities.credits && hasScope("credits")) {
      server.registerTool(
        "credits_consume",
        {
          description:
            "Consume 1 credit for the paywalled action. Pass an optional UUID idempotencyKey for safe retries.",
          inputSchema: z.strictObject({
            idempotencyKey: z.uuid().optional(),
          }),
        },
        async (input) => {
          try {
            const outcome = await withDataContext(async () => {
              const current = await revalidateUserKey();
              if (!current || !keyHasScope(current, "credits")) {
                return { kind: "unauthorized" as const };
              }
              const result = await consumeCredits(
                current.userId,
                1,
                "paywalled-action",
                input.idempotencyKey,
              );
              if (!result.ok) {
                return { kind: "insufficient" as const, credits: result.credits };
              }
              track("credits.consume", {
                userId: current.userId,
                props: { action: "paywalled-action", remaining: result.credits },
              });
              if (result.credits === 0) {
                notifyLater(
                  current.userId,
                  "warning",
                  "Credits exhausted",
                  "You've used all your credits. Upgrade to keep going.",
                );
              }
              return { kind: "ok" as const, credits: result.credits };
            });
            if (outcome.kind === "unauthorized") return toolError("Unauthorized");
            if (outcome.kind === "insufficient") {
              return toolError(
                JSON.stringify({ error: "insufficient credits", credits: outcome.credits }),
              );
            }
            return toolOk({ ok: true, credits: outcome.credits });
          } catch {
            return toolError("Credit consumption unavailable");
          }
        },
      );
    }

    if (capabilities.ai && hasScope(["read", "ai"])) {
      server.registerTool(
        "ai_tasks_list",
        {
          description: "List durable AI generation tasks for the authenticated user.",
          inputSchema: z.strictObject({}),
          annotations: { readOnlyHint: true },
        },
        async () => {
          try {
            const result = await withDataContext(async () => {
              const current = await revalidateUserKey();
              if (!current || !keyHasScope(current, ["read", "ai"])) return null;
              const tasks = (await getStore().tasks.list(current.userId)).map(publicTask);
              return { tasks };
            });
            return result ? toolOk(result) : toolError("Unauthorized");
          } catch {
            return toolError("AI tasks unavailable");
          }
        },
      );

      server.registerTool(
        "ai_task_get",
        {
          description: "Inspect a single AI generation task by UUID.",
          inputSchema: z.strictObject({ id: z.uuid() }),
          annotations: { readOnlyHint: true },
        },
        async (input) => {
          try {
            const result = await withDataContext(async () => {
              const current = await revalidateUserKey();
              if (!current || !keyHasScope(current, ["read", "ai"])) {
                return "unauthorized" as const;
              }
              const task = await getStore().tasks.find(input.id, current.userId);
              if (!task) return "not_found" as const;
              return { task: publicTask(task) };
            });
            if (result === "unauthorized") return toolError("Unauthorized");
            if (result === "not_found") return toolError("Task not found");
            return toolOk(result);
          } catch {
            return toolError("AI task lookup unavailable");
          }
        },
      );
    }

    if (capabilities.ai && hasScope("ai")) {
      server.registerTool(
        "ai_task_create",
        {
          description:
            "Submit a durable AI generation task (reserves 1 credit; requires a UUID idempotencyKey).",
          inputSchema: aiTaskCreateMcpInputSchema,
        },
        async (input) => {
          const { idempotencyKey, ...rest } = input;
          const parsed = generationRequestSchema.safeParse(rest);
          if (!parsed.success) {
            return toolError("Invalid generation request");
          }
          if (!generationAvailable()) {
            return toolError("AI binding not configured");
          }
          if (parsed.data.kind === "search" && !searchAvailable(getEnv())) {
            return toolError("Web search gateway not configured");
          }
          try {
            const outcome = await withDataContext(async () => {
              const current = await revalidateUserKey();
              if (!current || !keyHasScope(current, "ai")) {
                return { kind: "unauthorized" as const };
              }
              const result = await submitGeneration(current.userId, parsed.data, idempotencyKey);
              if ("conflict" in result) {
                return { kind: "conflict" as const };
              }
              if (!result.task) {
                return { kind: "rejected" as const, reason: result.reason };
              }
              return { kind: "ok" as const, task: publicTask(result.task) };
            });
            if (outcome.kind === "unauthorized") return toolError("Unauthorized");
            if (outcome.kind === "conflict") {
              return toolError("Idempotency key already used for different input");
            }
            if (outcome.kind === "rejected") {
              return toolError(
                outcome.reason === "credits"
                  ? "Insufficient credits"
                  : "Generation capacity reached",
              );
            }
            return toolOk(outcome.task);
          } catch {
            return toolError("Generation temporarily unavailable");
          }
        },
      );
    }

    if (capabilities.files && hasScope(["read", "files"])) {
      server.registerTool(
        "files_list",
        {
          description: "List uploaded files for the authenticated user with pagination.",
          inputSchema: filePageQuerySchema,
          annotations: { readOnlyHint: true },
        },
        async (input) => {
          try {
            const result = await withDataContext(async () => {
              const current = await revalidateUserKey();
              if (!current || !keyHasScope(current, ["read", "files"])) return null;
              return listFilePage(getStore().files, current.userId, input, uploadPolicy(getEnv()));
            });
            return result ? toolOk(result) : toolError("Unauthorized");
          } catch (error) {
            if (error instanceof FileError) return toolError(error.message);
            return toolError("Files list unavailable");
          }
        },
      );
    }

    if (capabilities.billing && hasScope("read")) {
      server.registerTool(
        "orders_list",
        {
          description: "List billing orders for the authenticated user.",
          inputSchema: z.strictObject({}),
          annotations: { readOnlyHint: true },
        },
        async () => {
          try {
            const result = await withDataContext(async () => {
              const current = await revalidateUserKey();
              if (!current || !keyHasScope(current, "read")) return null;
              return { orders: (await listOrders(current.userId)).map(publicOrder) };
            });
            return result ? toolOk(result) : toolError("Unauthorized");
          } catch {
            return toolError("Orders list unavailable");
          }
        },
      );
    }

    if (capabilities.credits && hasScope(["read", "credits"])) {
      server.registerTool(
        "usage_list",
        {
          description: "List recent credit usage events for the authenticated user.",
          inputSchema: z.strictObject({}),
          annotations: { readOnlyHint: true },
        },
        async () => {
          try {
            const result = await withDataContext(async () => {
              const current = await revalidateUserKey();
              if (!current || !keyHasScope(current, ["read", "credits"])) return null;
              const rows = await getStore().usage.list(current.userId);
              return {
                events: rows.map((e) => ({
                  ...e,
                  createdAt:
                    e.createdAt instanceof Date ? e.createdAt.getTime() : Number(e.createdAt),
                })),
              };
            });
            return result ? toolOk(result) : toolError("Unauthorized");
          } catch {
            return toolError("Usage list unavailable");
          }
        },
      );
    }

    const transport = new StreamableHTTPTransport({
      enableJsonResponse: c.req.header("accept") !== "text/event-stream",
    });
    await server.connect(transport);
    const response = await transport.handleRequest(c);
    return response ?? c.body(null, 202);
  });
}
