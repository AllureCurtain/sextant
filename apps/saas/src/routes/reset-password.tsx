import { BrandMark } from "#/components/brand-mark";
import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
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

const searchSchema = (search: Record<string, unknown>): { token?: string; error?: string } => ({
  token: typeof search.token === "string" ? search.token : undefined,
  error: typeof search.error === "string" ? search.error : undefined,
});

export const Route = createFileRoute("/reset-password")({
  validateSearch: searchSchema,
  component: ResetPassword,
});

const schema = z.object({
  password: z.string().min(8, "Password must be at least 8 characters"),
  confirm: z.string(),
});
type Values = z.infer<typeof schema>;

function ResetPassword() {
  const hydrated = useHydrated();
  const { token, error: linkError } = useSearch({ from: "/reset-password" });
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(schema) });

  async function onSubmit(values: Values) {
    setError(null);
    if (values.password !== values.confirm) {
      setError("Passwords do not match");
      return;
    }
    if (!token) {
      setError("Missing reset token");
      return;
    }
    const { error } = await authClient.resetPassword({
      newPassword: values.password,
      token,
    });
    if (error) {
      setError(error.message ?? "Could not reset password");
      return;
    }
    await navigate({ to: "/login" });
  }

  const invalid = Boolean(linkError) || !token;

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
          <CardTitle className="text-xl">Set a new password</CardTitle>
          <CardDescription>Choose a new password for your account</CardDescription>
        </CardHeader>
        {invalid ? (
          <CardContent>
            <p className="text-sm leading-relaxed text-ink-2">
              This reset link is invalid or has expired.{" "}
              <Link
                to="/forgot-password"
                className="font-semibold text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
              >
                Request a new one
              </Link>
              .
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
                <Label htmlFor="password">New password</Label>
                <Input
                  id="password"
                  type="password"
                  autoComplete="new-password"
                  {...register("password")}
                />
                {errors.password && <p className="text-xs text-down">{errors.password.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="confirm">Confirm password</Label>
                <Input
                  id="confirm"
                  type="password"
                  autoComplete="new-password"
                  {...register("confirm")}
                />
              </div>
              {error && <p className="text-sm text-down">{error}</p>}
            </CardContent>
            <CardFooter>
              <Button type="submit" className="w-full" disabled={isSubmitting || !hydrated}>
                {isSubmitting ? "Saving…" : "Set password"}
              </Button>
            </CardFooter>
          </form>
        )}
      </Card>
    </main>
  );
}
