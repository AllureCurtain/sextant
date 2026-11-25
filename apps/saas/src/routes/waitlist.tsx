import { createFileRoute, Link } from "@tanstack/react-router";
import { siteConfig } from "@sextant/site-config";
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
      const data = (await response.json()) as { ok?: boolean };
      if (!response.ok || data.ok !== true) throw new Error("Unable to save");
      setSaved(true);
    } catch {
      setError("We could not save your interest. Please try again shortly.");
    }
  }
  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in mx-auto w-full max-w-xl flex-1 px-4 py-16">
        <p className="label-caps text-signal">Waitlist</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-ink-1">
          Stay in the loop with {siteConfig.brand.name}
        </h1>
        <p className="mt-3 text-ink-2">
          Register your interest without creating an account. This form records your email for the
          site owner; it does not send a message or subscribe you to a newsletter.
        </p>
        <div className="mt-8 rounded-xl border border-border bg-panel p-6 shadow-xs">
          {!siteConfig.widgets.waitlist ? (
            <p>Waitlist registration is currently closed.</p>
          ) : saved ? (
            <p role="status" className="text-sm text-ink-1">
              Your interest has been recorded. No email was sent.
            </p>
          ) : (
            <form method="post" onSubmit={handleSubmit(join)}>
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
        <p className="mt-4 text-sm text-ink-3">
          Read our{" "}
          <Link to="/privacy" className="text-accent-700 underline">
            privacy notice
          </Link>{" "}
          before submitting. You can contact the site owner about your saved information.
        </p>
        <Link to="/roadmap" className="mt-6 inline-block text-sm text-accent-700">
          View roadmap
        </Link>
      </main>
    </div>
  );
}
