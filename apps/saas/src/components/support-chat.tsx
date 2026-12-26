import { useEffect, useRef, useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { authClient } from "#/lib/auth-client";
import { chatEnabled } from "#/lib/crisp";
import { chatConfigSchema, resolveChatConfig, type ChatConfig } from "#/lib/chat-config";
import { chatResetEvent, chatResetKey, startChat, type ChatController } from "#/lib/chat-widget";

const enabled = chatEnabled(import.meta.env.PROD, import.meta.env.VITE_CHAT_IN_DEVELOPMENT);
/** Anonymous support only: no automatic account ID, name or email disclosure. */
export function SupportChat() {
  const session = authClient.useSession();
  const owner = session.data?.user.id ?? null;
  const path = useLocation({ select: (location) => location.pathname });
  const [config, setConfig] = useState<ChatConfig>({ provider: "none" });
  const [refreshing, setRefreshing] = useState(false);
  const controller = useRef<ChatController | null>(null);
  const current = useRef({ path, refetch: () => session.refetch() });
  current.current = { path, refetch: () => session.refetch() };
  const previousOwner = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (!enabled) return;
    const abort = new AbortController();
    void fetch("/api/config", { signal: abort.signal })
      .then(async (response) => {
        if (!response.ok) return;
        const data = await response.json<{ chat?: unknown; crisp?: unknown }>();
        const parsed = chatConfigSchema.safeParse(data.chat);
        if (!abort.signal.aborted)
          setConfig(
            parsed.success
              ? parsed.data
              : data.chat === undefined
                ? resolveChatConfig({
                    CRISP_WEBSITE_ID: typeof data.crisp === "string" ? data.crisp : undefined,
                  })
                : { provider: "none" },
          );
      })
      .catch(() => {});
    return () => abort.abort();
  }, []);
  useEffect(() => {
    if (!enabled || config.provider === "none") return;
    controller.current = startChat(config);
    if (!session.isPending) {
      if (previousOwner.current !== undefined && previousOwner.current !== owner)
        controller.current?.reset();
      previousOwner.current = owner;
    }
    controller.current?.update(path, !session.isPending && !refreshing);
  }, [config, path, owner, session.isPending, refreshing]);
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    let refreshingCount = 0;
    const invalidate = () => {
      controller.current?.update(current.current.path, false);
      controller.current?.reset();
      setRefreshing(true);
      const ticket = ++refreshingCount;
      void current.current
        .refetch()
        .catch(() => {})
        .finally(() => {
          if (active && ticket === refreshingCount) setRefreshing(false);
        });
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key === chatResetKey) invalidate();
    };
    window.addEventListener(chatResetEvent, invalidate);
    window.addEventListener("storage", onStorage);
    return () => {
      active = false;
      window.removeEventListener(chatResetEvent, invalidate);
      window.removeEventListener("storage", onStorage);
    };
  }, []);
  return null;
}
