import { ProfileAvatar } from "#/components/profile-avatar";
import * as DropdownMenu from "@radix-ui/react-dropdown-menu";
import { siteConfig, navigationVisible } from "@sextant/site-config";
import { useQueryClient } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { CreditCard, LayoutDashboard, LogOut, UserRound } from "lucide-react";
import { useState } from "react";
import { Button } from "#/components/ui/button";
import { authClient } from "#/lib/auth-client";
import { clearPrivateQueries } from "#/lib/private-query";
import { useHydrated } from "#/lib/use-hydrated";

const destinations = {
  dashboard: { to: "/dashboard", icon: LayoutDashboard },
  profile: { to: "/settings", search: { tab: "profile" }, icon: UserRound },
  billing: { to: "/dashboard", hash: "billing", icon: CreditCard },
} as const;
const itemClass =
  "flex min-h-10 cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-ink-1 outline-none transition-colors data-highlighted:bg-panel-2 data-disabled:pointer-events-none data-disabled:opacity-50";

/** Configurable destinations; sign-out and private-cache cleanup remain application actions. */
export function AccountMenu({ email, isAdmin = false }: { email: string; isAdmin?: boolean }) {
  const hydrated = useHydrated();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  async function logout() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      const result = await authClient.signOut();
      if (result.error) throw new Error();
      await clearPrivateQueries(queryClient);
      setOpen(false);
      await navigate({ to: "/" });
    } catch {
      setError("Could not log out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <DropdownMenu.Root open={open} onOpenChange={setOpen}>
      <DropdownMenu.Trigger asChild>
        <Button
          variant="outline"
          size="sm"
          disabled={!hydrated || busy}
          aria-label="Account menu"
          className="glass-pill h-9 min-w-9 rounded-full px-2.5 font-medium"
        >
          <ProfileAvatar />
          <span className="hidden sm:inline">Account</span>
        </Button>
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          collisionPadding={12}
          className="glass-surface z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] w-64 max-w-[calc(100vw-1.5rem)] overflow-y-auto rounded-[20px] p-1.5"
        >
          <DropdownMenu.Label className="truncate px-3 py-2 font-mono text-xs text-ink-3">
            {email}
          </DropdownMenu.Label>
          {siteConfig.navigation.account
            .filter((item) => navigationVisible(item, isAdmin))
            .map((item) => {
              const { icon: Icon, ...destination } = item.to
                ? { to: item.to, icon: UserRound }
                : destinations[item.key as keyof typeof destinations];
              return (
                <DropdownMenu.Item key={item.key} asChild>
                  <Link {...destination} className={itemClass}>
                    <Icon aria-hidden="true" className="h-4 w-4 text-ink-3" />
                    {item.label}
                  </Link>
                </DropdownMenu.Item>
              );
            })}
          <DropdownMenu.Separator className="my-1.5 h-px bg-border" />
          <DropdownMenu.Item
            className={itemClass}
            disabled={busy}
            onSelect={(event) => {
              event.preventDefault();
              void logout();
            }}
          >
            <LogOut aria-hidden="true" className="h-4 w-4 text-ink-3" />
            {busy ? "Logging out…" : "Log out"}
          </DropdownMenu.Item>
          {error && (
            <p role="alert" className="px-3 py-2 text-sm text-down">
              {error}
            </p>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
