import { createFileRoute, Link } from "@tanstack/react-router";
import { capabilities, siteConfig } from "@sextant/site-config";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { z } from "zod";
import { SiteHeader } from "#/components/site-header";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import { useHydrated } from "#/lib/use-hydrated";

export const Route = createFileRoute("/waitlist")({ component: Waitlist });
const schema = z.object({ email: z.string().trim().email("Enter a valid email address").max(320) });
type Values = z.infer<typeof schema>;

function Waitlist() {
  const hydrated = useHydrated();
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [unsubEmail, setUnsubEmail] = useState("");
  const [unsubBusy, setUnsubBusy] = useState(false);
  const [unsubResult, setUnsubResult] = useState<string | null>(null);
  const [unsubError, setUnsubError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function join(values: Values) {
    setError(null);
    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: values.email, source: "waitlist-page" }),
        signal: AbortSignal.timeout(15000),
      });
      const data = await response.json<{ ok?: boolean }>();
      if (!response.ok || data.ok !== true) throw new Error("Unable to save");
      setSaved(true);
    } catch {
      setError("We could not save your interest. Please try again shortly.");
    }
  }

  async function handleUnsubscribe(event: React.FormEvent) {
    event.preventDefault();
    setUnsubError(null);
    setUnsubResult(null);
    const parsed = schema.safeParse({ email: unsubEmail });
    if (!parsed.success) {
      setUnsubError(parsed.error.issues[0]?.message ?? "Enter a valid email address");
      return;
    }
    setUnsubBusy(true);
    try {
      const response = await fetch("/api/newsletter/unsubscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: parsed.data.email, source: "waitlist-page" }),
        signal: AbortSignal.timeout(15000),
      });
      const data = await response.json<{ ok?: boolean; status?: string; error?: string }>();
      if (!response.ok || data.ok !== true) {
        throw new Error(data.error ?? "Newsletter unsubscribe is temporarily unavailable.");
      }
      setUnsubResult(
        data.status === "pending"
          ? "Unsubscribe recorded and queued for provider synchronization."
          : "You have been unsubscribed from newsletter updates.",
      );
      setUnsubEmail("");
    } catch (cause) {
      setUnsubError(
        cause instanceof Error ? cause.message : "Could not process unsubscribe request.",
      );
    } finally {
      setUnsubBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in mx-auto w-full max-w-xl flex-1 px-4 py-16 sm:px-6">
        <h1 className="display-type text-3xl font-extrabold text-ink-1 sm:text-4xl">
          Stay in the loop with {siteConfig.brand.name}
        </h1>
        <p className="mt-3 text-base leading-relaxed text-ink-2">
          Register your interest without creating an account. This form records your email for the
          site owner; it does not send a message or subscribe you to a newsletter.
        </p>
        <div className="glass-surface mt-8 rounded-[24px] p-6">
          {!siteConfig.widgets.waitlist ? (
            <p className="text-sm text-ink-2">Waitlist registration is currently closed.</p>
          ) : saved ? (
            <p role="status" className="text-sm font-medium text-ink-1">
              Your interest has been recorded. No email was sent.
            </p>
          ) : (
            <form
              method="post"
              onSubmit={(event) => {
                void handleSubmit(join)(event);
              }}
            >
              <fieldset disabled={!hydrated || isSubmitting} className="space-y-4">
                <div>
                  <Label htmlFor="waitlist-email">Email address</Label>
                  <Input
                    id="waitlist-email"
                    type="email"
                    autoComplete="email"
                    maxLength={320}
                    required
                    {...register("email")}
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? "waitlist-error" : undefined}
                    className="mt-2"
                  />
                  {errors.email && (
                    <p id="waitlist-error" role="alert" className="mt-2 text-sm text-down">
                      {errors.email.message}
                    </p>
                  )}
                </div>
                <Button type="submit" className="w-full">
                  {isSubmitting ? "Saving…" : "Join waitlist"}
                </Button>
              </fieldset>
              {error && (
                <p role="alert" className="mt-3 text-sm text-down">
                  {error}
                </p>
              )}
            </form>
          )}
        </div>

        {capabilities.newsletter && (
          <details className="glass-surface mt-5 rounded-[22px] p-5">
            <summary className="cursor-pointer text-sm font-semibold text-ink-1 select-none">
              Subscribed to the newsletter? Unsubscribe anytime
            </summary>
            <p className="mt-2 text-xs leading-relaxed text-ink-2">
              Remove an address from product &amp; guide dispatches without signing in.
            </p>
            <form
              onSubmit={(event) => {
                void handleUnsubscribe(event);
              }}
              className="mt-4 space-y-3"
            >
              <fieldset disabled={!hydrated || unsubBusy} className="space-y-3">
                <div>
                  <Label htmlFor="newsletter-unsubscribe-email">Subscribed email</Label>
                  <Input
                    id="newsletter-unsubscribe-email"
                    type="email"
                    autoComplete="email"
                    maxLength={254}
                    required
                    value={unsubEmail}
                    onChange={(event) => setUnsubEmail(event.target.value)}
                    placeholder="you@example.com"
                    className="mt-1.5"
                  />
                </div>
                <Button type="submit" variant="outline" size="sm">
                  {unsubBusy ? "Unsubscribing…" : "Unsubscribe"}
                </Button>
              </fieldset>
              {unsubResult && <p className="text-sm font-medium text-up">{unsubResult}</p>}
              {unsubError && (
                <p role="alert" className="text-sm text-down">
                  {unsubError}
                </p>
              )}
            </form>
          </details>
        )}

        <p className="mt-5 text-sm text-ink-3">
          Read our{" "}
          <Link
            to="/privacy"
            className="font-medium text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
          >
            privacy notice
          </Link>{" "}
          before submitting. You can contact the site owner about your saved information.
        </p>
        <Link
          to="/roadmap"
          className="mt-6 inline-flex items-center text-sm font-semibold text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
        >
          View roadmap
        </Link>
      </main>
    </div>
  );
}
