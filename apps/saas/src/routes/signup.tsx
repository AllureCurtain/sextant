import { capabilities, siteConfig } from "@sextant/site-config";
import { SIGNUP_CREDITS } from "#/config/entitlements";
import { BrandMark } from "#/components/brand-mark";
import { LocaleSwitcher } from "#/components/locale-switcher";
import { ThemeToggle } from "#/components/theme-toggle";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { Github } from "lucide-react";
import { authClient } from "#/lib/auth-client";
import { useT } from "#/lib/i18n";
import { startSocialSignIn } from "#/lib/social-sign-in";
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

export const Route = createFileRoute("/signup")({ component: Signup });

const signupSchema = z.object({
  name: z.string().min(1, "Enter your name"),
  email: z.string().email("Enter a valid email"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});
type SignupValues = z.infer<typeof signupSchema>;

function Signup() {
  const t = useT();
  const hydrated = useHydrated();
  const navigate = useNavigate();
  const { refetch: refreshSession } = authClient.useSession();
  const { data: config } = useAppConfig();
  const [error, setError] = useState<string | null>(null);
  const [errorReference, setErrorReference] = useState<string>();
  const [googleLoading, setGoogleLoading] = useState(false);
  const [githubLoading, setGithubLoading] = useState(false);
  const [awaitingVerification, setAwaitingVerification] = useState(false);
  const {
    register,
    watch,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignupValues>({ resolver: zodResolver(signupSchema) });
  const credentialEnabled = config?.credentialLogin !== false;
  const googleEnabled = config?.googleOAuth === true;
  const githubEnabled = config?.githubOAuth === true;
  const hasSocialOAuth = googleEnabled || githubEnabled;

  async function onSubmit(values: SignupValues) {
    setError(null);
    setErrorReference(undefined);
    const { data, error } = await authClient.signUp.email({
      name: values.name,
      email: values.email,
      password: values.password,
      callbackURL: "/dashboard",
    });
    if (error) {
      setError(error.message ?? "Sign up failed");
      return;
    }
    if (!data?.token) {
      setAwaitingVerification(true);
      return;
    }
    await refreshSession();
    await navigate({ to: "/dashboard" });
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
        className="glow pointer-events-none absolute inset-0 bg-[radial-gradient(70%_55%_at_20%_0%,var(--hb-glow-a),transparent_70%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_45%_at_88%_92%,var(--hb-glow-b),transparent_70%)]"
      />

      {/* Top bar */}
      <div className="relative z-10 mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4 sm:px-6">
        <Link
          to="/"
          className="hb-ink-1 text-base font-bold tracking-[-0.03em] transition-opacity duration-200 hover:opacity-80"
        >
          <BrandMark />
        </Link>
        <div className="flex items-center gap-2.5">
          <p className="hb-ink-3 text-sm">
            {t("auth.haveAccount")}{" "}
            <Link
              to="/login"
              className="hb-ink-1 font-semibold underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
            >
              {t("auth.logInLink")}
            </Link>
          </p>
          {siteConfig.widgets.localeSwitcher !== false && <LocaleSwitcher />}
          {siteConfig.widgets.themeToggle && <ThemeToggle />}
        </div>
      </div>

      <div className="relative z-10 mx-auto grid w-full max-w-5xl flex-1 items-center gap-12 px-4 py-12 sm:px-6 lg:grid-cols-[1.05fr_400px]">
        {/* Brand pitch — clean display typography without eyebrow capsule */}
        <div className="hidden lg:block">
          <h1 className="display-type hb-ink-1 text-4xl leading-[1.04] font-extrabold tracking-[-0.035em] sm:text-5xl">
            {siteConfig.brand.tagline}
          </h1>
          <p className="hb-ink-2 mt-5 max-w-md text-base leading-relaxed">
            {t("auth.signupPitch")}
          </p>
          <ul className="mt-8 space-y-3">
            {[
              ...(capabilities.credits
                ? [t("auth.freeCreditsBullet", { credits: SIGNUP_CREDITS })]
                : []),
              ...(capabilities.ai && config?.ai ? [t("appShell.aiWorkspace")] : []),
              ...(capabilities.files ? ["Private file storage"] : []),
              ...(capabilities.apiKeys ? ["Personal API keys"] : []),
            ].map((x) => (
              <li key={x} className="hb-ink-2 flex items-center gap-3 text-sm">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-coral-500" />
                {x}
              </li>
            ))}
          </ul>
        </div>

        {/* Form card */}
        <Card className="page-in mx-auto w-full max-w-[400px] rounded-2xl border border-border bg-panel shadow-sm dark:shadow-none">
          <CardHeader>
            <CardTitle className="text-xl">{t("auth.signupTitle")}</CardTitle>
            <CardDescription>{t("auth.signupDesc")}</CardDescription>
          </CardHeader>
          {awaitingVerification ? (
            <CardContent>
              <p className="text-sm leading-relaxed text-ink-2">
                Check your email — we sent a verification link. Confirm your address to finish
                creating your account, then{" "}
                <Link
                  to="/login"
                  className="font-semibold text-ink-1 underline decoration-coral-500 underline-offset-3 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
                >
                  log in
                </Link>
                .
              </p>
              <VerificationResend email={watch("email") ?? ""} />
            </CardContent>
          ) : (
            <form
              method="post"
              onSubmit={(event) => {
                void handleSubmit(onSubmit)(event);
              }}
            >
              <CardContent className="space-y-4">
                {credentialEnabled && (
                  <>
                    <div className="space-y-1.5">
                      <Label htmlFor="name">{t("auth.nameLabel")}</Label>
                      <Input id="name" autoComplete="name" {...register("name")} />
                      {errors.name && <p className="text-xs text-down">{errors.name.message}</p>}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="email">{t("auth.emailLabel")}</Label>
                      <Input id="email" type="email" autoComplete="email" {...register("email")} />
                      {errors.email && <p className="text-xs text-down">{errors.email.message}</p>}
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="password">{t("auth.passwordLabel")}</Label>
                      <Input
                        id="password"
                        type="password"
                        autoComplete="new-password"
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
                      <span className="mt-1 block font-mono text-xs">
                        Reference: {errorReference}
                      </span>
                    )}
                  </p>
                )}
              </CardContent>
              <CardFooter className="flex-col gap-3">
                {credentialEnabled && (
                  <>
                    <Button
                      type="submit"
                      className="w-full disabled:opacity-75"
                      disabled={isSubmitting || !hydrated}
                    >
                      {isSubmitting ? t("auth.creatingAccount") : t("auth.signupTitle")}
                    </Button>
                    <div className="flex w-full items-center gap-3 py-0.5">
                      <span className="h-px flex-1 bg-border" />
                      <span className="text-[11px] text-ink-3">{t("auth.orDivider")}</span>
                      <span className="h-px flex-1 bg-border" />
                    </div>
                  </>
                )}
                <div className="flex w-full flex-col gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size={credentialEnabled && !hasSocialOAuth ? "sm" : "default"}
                    className={
                      credentialEnabled && !hasSocialOAuth
                        ? "w-full border-border bg-transparent text-ink-3 disabled:opacity-45"
                        : "w-full"
                    }
                    onClick={() => {
                      void signInWithGoogle();
                    }}
                    disabled={googleLoading || !googleEnabled}
                    title={googleEnabled ? undefined : "Google sign-in is currently unavailable"}
                  >
                    {googleLoading ? t("auth.redirecting") : t("auth.continueGoogle")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size={credentialEnabled && !hasSocialOAuth ? "sm" : "default"}
                    className={
                      credentialEnabled && !hasSocialOAuth
                        ? "w-full border-border bg-transparent text-ink-3 disabled:opacity-45"
                        : "w-full"
                    }
                    onClick={() => {
                      void signInWithGithub();
                    }}
                    disabled={githubLoading || !githubEnabled}
                    title={githubEnabled ? undefined : "GitHub sign-in is currently unavailable"}
                  >
                    <Github className="h-3.5 w-3.5" />
                    {githubLoading ? t("auth.redirecting") : t("auth.continueGithub")}
                  </Button>
                </div>
                {!credentialEnabled && !googleEnabled && !githubEnabled && (
                  <p className="text-center text-xs text-ink-3">
                    Sign-in is unavailable. Contact the site owner to configure a login method.
                  </p>
                )}
              </CardFooter>
            </form>
          )}
        </Card>
      </div>
    </main>
  );
}
