import { BrandMark } from "#/components/brand-mark";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { authClient } from "#/lib/auth-client";
import { useHydrated } from "#/lib/use-hydrated";
import { Button } from "#/components/ui/button";
import { Input } from "#/components/ui/input";
import { Label } from "#/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "#/components/ui/card";

export const Route = createFileRoute("/forgot-password")({ component: ForgotPassword });

const schema = z.object({ email: z.string().email("Enter a valid email") });
type Values = z.infer<typeof schema>;

function ForgotPassword() {
  const hydrated = useHydrated();
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    setError(null);
    const { error } = await authClient.requestPasswordReset({
      email: values.email,
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) {
      setError(error.message ?? "Could not send reset email");
      return;
    }
    setSent(true);
  }

  return (
    <main className="hero-band relative flex min-h-screen flex-col items-center justify-center overflow-hidden px-4 py-16">
      <div
        aria-hidden="true"
        className="glow pointer-events-none absolute inset-0 bg-[radial-gradient(68%_50%_at_50%_0%,var(--hb-glow-a),transparent_72%)]"
      />
      <Link
        to="/"
        className="relative z-10 mb-7 text-base font-bold tracking-[-0.03em] text-ink-1 transition-opacity duration-200 hover:opacity-80"
      >
        <BrandMark />
      </Link>
      <Card className="glass-surface page-in relative z-10 w-full max-w-[380px] rounded-[26px]">
        <CardHeader>
          <CardTitle className="text-xl">Reset password</CardTitle>
          <CardDescription>We&apos;ll email you a reset link</CardDescription>
        </CardHeader>
        {sent ? (
          <CardContent>
            <p className="text-sm leading-relaxed text-ink-2">
              If an account exists for that email, a reset link is on its way.
            </p>
          </CardContent>
        ) : (
          <form
            method="post"
            onSubmit={(event) => {
              void handleSubmit(onSubmit)(event);
            }}
          >
            <CardContent className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input id="email" type="email" autoComplete="email" {...register("email")} />
                {errors.email && <p className="text-xs text-down">{errors.email.message}</p>}
              </div>
              {error && <p className="text-sm text-down">{error}</p>}
            </CardContent>
            <CardFooter>
              <Button type="submit" className="w-full" disabled={isSubmitting || !hydrated}>
                {isSubmitting ? "Sending…" : "Send reset link"}
              </Button>
            </CardFooter>
          </form>
        )}
      </Card>
      <p className="relative z-10 mt-5 text-center text-sm text-ink-3">
        <Link
          to="/login"
          className="font-semibold text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
        >
          Back to login
        </Link>
      </p>
    </main>
  );
}
