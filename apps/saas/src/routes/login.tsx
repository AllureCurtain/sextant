import { capabilities, siteConfig } from "@sextant/site-config";
import { BrandMark } from "#/components/brand-mark";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { Github } from "lucide-react";
import { authClient } from "#/lib/auth-client";
import { requestReference, startSocialSignIn } from "#/lib/social-sign-in";
import { useHydrated } from "#/lib/use-hydrated";
import { useAppConfig } from "#/lib/api";
import { VerificationResend } from "#/components/verification-resend";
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

export const Route = createFileRoute("/login")({
  validateSearch: (
    search: Record<string, unknown>,
  ): { error?: string; reference?: string; provider?: "google" | "github" } => ({
    error: typeof search.error === "string" ? search.error : undefined,
    reference: requestReference(search.reference),
    provider:
      search.provider === "google" || search.provider === "github" ? search.provider : undefined,
  }),
  component: Login,
});

const loginSchema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});
type LoginValues = z.infer<typeof loginSchema>;

function Login() {
  const search = Route.useSearch();
  const hydrated = useHydrated();
  const { data: config } = useAppConfig();
  const [error, setError] = useState<string | null>(
    search.error === "access_denied"
      ? search.provider === "github"
        ? "GitHub sign-in was canceled. You can try again."
        : search.provider === "google"
          ? "Google sign-in was canceled. You can try again."
          : "Sign-in was canceled. You can try again."
      : search.error
        ? "Sign-in could not be completed. Please try again."
        : null,
  );
  const [errorReference, setErrorReference] = useState(search.reference);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [githubLoading, setGithubLoading] = useState(false);
  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues>({ resolver: zodResolver(loginSchema) });
  const credentialEnabled = config?.credentialLogin !== false;
  const googleEnabled = config?.googleOAuth === true;
  const githubEnabled = config?.githubOAuth === true;

  async function onSubmit(values: LoginValues) {
    setError(null);
    setErrorReference(undefined);
    const { error } = await authClient.signIn.email({
      email: values.email,
      password: values.password,
    });
    if (error) {
      setError(error.message ?? "Invalid email or password");
      return;
    }
    // Start the protected document with the newly issued cookie; an anonymous
    // useSession snapshot from the verification redirect can otherwise race it.
    window.location.assign("/dashboard");
  }

  async function signInWithGoogle() {
    setError(null);
    setErrorReference(undefined);
    setGoogleLoading(true);
    const result = await startSocialSignIn("google");
    if (result.failed) {
      setError("Google sign-in could not be started. Please try again.");
      setErrorReference(result.reference);
    }
    setGoogleLoading(false);
  }

  async function signInWithGithub() {
    setError(null);
    setErrorReference(undefined);
    setGithubLoading(true);
    const result = await startSocialSignIn("github");
    if (result.failed) {
      setError("GitHub sign-in could not be started. Please try again.");
      setErrorReference(result.reference);
    }
    setGithubLoading(false);
  }

  return (
    <main className="hero-band relative flex min-h-screen flex-col overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(70%_55%_at_20%_0%,var(--hb-glow-a),transparent_70%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_45%_at_90%_100%,var(--hb-glow-b),transparent_70%)]"
      />

      {/* Top bar */}
      <div className="relative z-10 flex h-14 items-center justify-between px-4 sm:px-8">
        <Link
          to="/"
          className="hb-ink-1 text-[15px] font-semibold tracking-tight transition-opacity hover:opacity-70"
        >
          <BrandMark />
        </Link>
        <p className="hb-ink-3 text-sm">
          No account?{" "}
          <Link
            to="/signup"
            className="hb-ink-1 font-medium underline decoration-[var(--hb-ink-3)] underline-offset-2 hover:opacity-80"
          >
            Sign up
          </Link>
        </p>
      </div>

      <div className="relative z-10 mx-auto grid w-full max-w-4xl flex-1 items-center gap-10 px-4 py-12 lg:grid-cols-2">
        {/* Brand pitch — hidden on small screens */}
        <div className="hidden lg:block">
          <p className="hb-panel hb-border hb-ink-2 inline-flex items-center rounded-full border px-3.5 py-1.5 text-xs font-medium">
            {siteConfig.brand.name}
          </p>
          <h1 className="hb-ink-1 mt-6 text-4xl font-bold tracking-[-0.03em] leading-[1.05] sm:text-5xl">
            {siteConfig.brand.tagline}
          </h1>
          <p className="hb-ink-2 mt-5 max-w-sm text-base leading-relaxed">
            Log in to your account to pick up where you left off.
          </p>
          <ul className="mt-8 space-y-2.5">
            {[
              "Your account and preferences",
              ...(capabilities.apiKeys ? ["Personal API keys"] : []),
              ...(capabilities.files ? ["Private file storage"] : []),
              ...(capabilities.ai && config?.ai ? ["AI workspace"] : []),
              ...(capabilities.billing && config?.stripe
                ? ["Subscription and billing management"]
                : []),
            ].map((item) => (
              <li key={item} className="hb-ink-2 flex items-center gap-2.5 text-sm">
                <span className="hb-panel h-1.5 w-1.5 rounded-full" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        {/* Form card */}
        <Card className="page-in mx-auto w-full max-w-sm border-border bg-panel">
          <CardHeader>
            <CardTitle>Log in</CardTitle>
            <CardDescription>
              {credentialEnabled
                ? "Enter your credentials to continue"
                : "Choose an available sign-in method"}
            </CardDescription>
          </CardHeader>
          <form method="post" onSubmit={handleSubmit(onSubmit)}>
            <CardContent className="space-y-4">
              {credentialEnabled && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="email">Email</Label>
                    <Input id="email" type="email" autoComplete="email" {...register("email")} />
                    {errors.email && <p className="text-xs text-down">{errors.email.message}</p>}
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="password">Password</Label>
                      <Link
                        to="/forgot-password"
                        className="text-xs text-ink-3 underline decoration-border-strong underline-offset-2 transition-colors hover:text-ink-1"
                      >
                        Forgot password?
                      </Link>
                    </div>
                    <Input
                      id="password"
                      type="password"
                      autoComplete="current-password"
                      {...register("password")}
                    />
                    {errors.password && (
                      <p className="text-xs text-down">{errors.password.message}</p>
                    )}
                  </div>
                </>
              )}
              {error && (
                <p role="alert" className="text-sm text-down">
                  {error}
                  {errorReference && (
                    <span className="mt-1 block text-xs">Reference: {errorReference}</span>
                  )}
                </p>
              )}
            </CardContent>
            <CardFooter className="flex-col gap-3">
              {credentialEnabled && (
                <>
                  <Button type="submit" className="w-full" disabled={isSubmitting || !hydrated}>
                    {isSubmitting ? "Logging in…" : "Log in"}
                  </Button>
                  <div className="flex w-full items-center gap-3">
                    <span className="h-px flex-1 bg-border" />
                    <span className="text-xs text-ink-3">or</span>
                    <span className="h-px flex-1 bg-border" />
                  </div>
                </>
              )}
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={signInWithGoogle}
                disabled={googleLoading || !googleEnabled}
                title={googleEnabled ? undefined : "Google sign-in is currently unavailable"}
              >
                {googleLoading ? "Redirecting…" : "Continue with Google"}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={signInWithGithub}
                disabled={githubLoading || !githubEnabled}
                title={githubEnabled ? undefined : "GitHub sign-in is currently unavailable"}
              >
                <Github className="h-4 w-4" />
                {githubLoading ? "Redirecting…" : "Continue with GitHub"}
              </Button>
              {!googleEnabled && !githubEnabled && config && (
                <p className="text-center text-xs text-ink-3">
                  {credentialEnabled
                    ? "Social sign-in is currently unavailable. Use email and password."
                    : "Sign-in is unavailable. Contact the site owner to configure a login method."}
                </p>
              )}
            </CardFooter>
          </form>
          {credentialEnabled && config?.requireEmailVerification && (
            <VerificationResend email={watch("email") ?? ""} />
          )}
        </Card>
      </div>
    </main>
  );
}
