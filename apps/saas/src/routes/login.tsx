import { capabilities, siteConfig } from "@sextant/site-config";
import { BrandMark } from "#/components/brand-mark";
import { LocaleSwitcher } from "#/components/locale-switcher";
import { ThemeToggle } from "#/components/theme-toggle";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";
import { Check, Github, Mail } from "lucide-react";
import { authClient } from "#/lib/auth-client";
import { useT } from "#/lib/i18n";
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
const magicEmailSchema = z.string().trim().email("Enter a valid email");

function Login() {
  const t = useT();
  const search = Route.useSearch();
  const hydrated = useHydrated();
  const { data: config } = useAppConfig();
  const [authMode, setAuthMode] = useState<"password" | "magic-link">("password");
  const [magicLinkSentTo, setMagicLinkSentTo] = useState<string | null>(null);
  const [magicLinkBusy, setMagicLinkBusy] = useState(false);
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
  const hasSocialOAuth = googleEnabled || githubEnabled;
  const currentEmail = watch("email") ?? "";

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
    window.location.assign("/dashboard");
  }

  async function sendMagicLink(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setErrorReference(undefined);
    const parsed = magicEmailSchema.safeParse(currentEmail);
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Enter a valid email");
      return;
    }
    setMagicLinkBusy(true);
    try {
      const { error: magicError } = await authClient.signIn.magicLink({
        email: parsed.data,
        callbackURL: "/dashboard",
      });
      if (magicError) {
        setError(magicError.message ?? "Could not send sign-in link. Please try again.");
        return;
      }
      setMagicLinkSentTo(parsed.data);
    } catch {
      setError("Could not send sign-in link. Please try again.");
    } finally {
      setMagicLinkBusy(false);
    }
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
            {t("auth.noAccount")}{" "}
            <Link
              to="/signup"
              className="hb-ink-1 font-semibold underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
            >
              {t("auth.signUpLink")}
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
          <p className="hb-ink-2 mt-5 max-w-md text-base leading-relaxed">{t("auth.loginPitch")}</p>
          <ul className="mt-8 space-y-3">
            {[
              "Your account and preferences",
              ...(capabilities.apiKeys ? ["Personal API keys"] : []),
              ...(capabilities.files ? ["Private file storage"] : []),
              ...(capabilities.ai && config?.ai ? [t("appShell.aiWorkspace")] : []),
              ...(capabilities.billing && config?.stripe
                ? ["Subscription and billing management"]
                : []),
            ].map((item) => (
              <li key={item} className="hb-ink-2 flex items-center gap-3 text-sm">
                <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-coral-500" />
                {item}
              </li>
            ))}
          </ul>
        </div>

        {/* Form card */}
        <Card className="page-in mx-auto w-full max-w-[400px] rounded-2xl border border-border bg-panel shadow-sm dark:shadow-none">
          <CardHeader>
            <CardTitle className="text-xl">{t("auth.loginTitle")}</CardTitle>
            <CardDescription>
              {credentialEnabled
                ? authMode === "magic-link"
                  ? t("auth.magicLinkDesc")
                  : t("auth.passwordDesc")
                : t("auth.chooseMethodDesc")}
            </CardDescription>
          </CardHeader>
          <form
            method="post"
            onSubmit={(event) => {
              void (authMode === "magic-link"
                ? sendMagicLink(event)
                : handleSubmit(onSubmit)(event));
            }}
          >
            <CardContent className="space-y-4">
              {credentialEnabled && (
                <>
                  <div
                    role="group"
                    aria-label="Email sign-in mode"
                    className="grid grid-cols-2 gap-0.5 rounded-lg border border-border bg-panel-2 p-0.5"
                  >
                    <button
                      type="button"
                      aria-pressed={authMode === "password"}
                      onClick={() => {
                        setAuthMode("password");
                        setMagicLinkSentTo(null);
                        setError(null);
                      }}
                      className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-[background-color,color,box-shadow] duration-150 ${
                        authMode === "password"
                          ? "bg-panel text-ink-1 shadow-xs ring-1 ring-border"
                          : "text-ink-3 hover:text-ink-1"
                      }`}
                    >
                      {t("auth.modePassword")}
                    </button>
                    <button
                      type="button"
                      aria-pressed={authMode === "magic-link"}
                      onClick={() => {
                        setAuthMode("magic-link");
                        setMagicLinkSentTo(null);
                        setError(null);
                      }}
                      className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold transition-[background-color,color,box-shadow] duration-150 ${
                        authMode === "magic-link"
                          ? "bg-panel text-ink-1 shadow-xs ring-1 ring-border"
                          : "text-ink-3 hover:text-ink-1"
                      }`}
                    >
                      {t("auth.modeEmailLink")}
                    </button>
                  </div>

                  {authMode === "magic-link" && magicLinkSentTo ? (
                    <div
                      role="status"
                      className="rounded-xl border border-border bg-panel-2/65 p-4 text-sm text-ink-1"
                    >
                      <p className="flex items-center gap-2 font-semibold text-up">
                        <Check className="h-4 w-4 shrink-0" />
                        {t("auth.linkSentTitle")}
                      </p>
                      <p className="mt-1.5 text-xs leading-relaxed text-ink-2">
                        We sent a 15-minute sign-in link to{" "}
                        <span className="font-semibold text-ink-1">{magicLinkSentTo}</span>. Open it
                        on this device to continue straight to your dashboard.
                      </p>
                      <button
                        type="button"
                        onClick={() => setMagicLinkSentTo(null)}
                        className="mt-3 cursor-pointer text-xs font-semibold text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
                      >
                        {t("auth.differentAddress")}
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-1.5">
                        <Label htmlFor="email">{t("auth.emailLabel")}</Label>
                        <Input
                          id="email"
                          type="email"
                          autoComplete="email"
                          {...register("email")}
                        />
                        {authMode === "password" && errors.email && (
                          <p className="text-xs text-down">{errors.email.message}</p>
                        )}
                      </div>
                      {authMode === "password" && (
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between">
                            <Label htmlFor="password">{t("auth.passwordLabel")}</Label>
                            <Link
                              to="/forgot-password"
                              className="text-xs font-medium text-ink-3 underline decoration-border-strong underline-offset-3 transition-colors hover:text-ink-1"
                            >
                              {t("auth.forgotPassword")}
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
                      )}
                    </>
                  )}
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
                  {authMode === "magic-link" ? (
                    !magicLinkSentTo && (
                      <Button
                        type="submit"
                        className="w-full disabled:opacity-75"
                        disabled={magicLinkBusy || !hydrated}
                      >
                        <Mail className="h-4 w-4" />
                        {magicLinkBusy ? t("auth.sendingLink") : t("auth.sendSignInLink")}
                      </Button>
                    )
                  ) : (
                    <Button
                      type="submit"
                      className="w-full disabled:opacity-75"
                      disabled={isSubmitting || !hydrated}
                    >
                      {isSubmitting ? t("auth.loggingIn") : t("auth.loginTitle")}
                    </Button>
                  )}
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
          {credentialEnabled && authMode === "password" && config?.requireEmailVerification && (
            <div className="px-5 pb-5">
              <VerificationResend email={currentEmail} />
            </div>
          )}
        </Card>
      </div>
    </main>
  );
}
