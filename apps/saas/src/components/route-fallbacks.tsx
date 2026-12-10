import { Link, useRouter, type ErrorComponentProps } from "@tanstack/react-router";
import { Compass, RotateCcw, TriangleAlert } from "lucide-react";
import { SiteHeader } from "#/components/site-header";
import { Button } from "#/components/ui/button";

export function NotFoundFallback() {
  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-24 text-center sm:px-6">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-coral-100 text-coral-600 dark:text-coral-500">
          <Compass className="h-7 w-7" />
        </div>
        <p className="mt-5 font-mono text-xs font-semibold tracking-widest text-coral-600 uppercase dark:text-coral-500">
          404 · Off course
        </p>
        <h1 className="display-type mt-2 text-3xl font-extrabold text-ink-1 sm:text-4xl">
          Page not found
        </h1>
        <p className="mt-3 max-w-md text-base leading-relaxed text-ink-2">
          This route does not exist or its module is disabled in the current deployment
          configuration.
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/"
            className="inline-flex h-10 items-center justify-center rounded-full bg-ink-1 px-5 text-sm font-semibold text-page transition-opacity hover:opacity-90"
          >
            Back to home
          </Link>
          <Link
            to="/docs"
            className="inline-flex h-10 items-center justify-center rounded-full border border-border-strong bg-panel px-5 text-sm font-semibold text-ink-1 transition-colors hover:bg-panel-2"
          >
            Browse docs
          </Link>
        </div>
      </main>
    </div>
  );
}

export function ErrorFallback({ error, reset }: ErrorComponentProps) {
  const router = useRouter();
  const message =
    error instanceof Error && error.message
      ? error.message
      : "An unexpected client or server error interrupted this view.";

  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center px-4 py-24 text-center sm:px-6">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-panel-2 text-down ring-1 ring-border">
          <TriangleAlert className="h-7 w-7" />
        </div>
        <p className="mt-5 font-mono text-xs font-semibold tracking-widest text-down uppercase">
          Unexpected fault
        </p>
        <h1 className="display-type mt-2 text-3xl font-extrabold text-ink-1 sm:text-4xl">
          Something interrupted this page
        </h1>
        <p role="alert" className="mt-3 max-w-md text-sm leading-relaxed text-ink-2">
          {message}
        </p>
        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Button
            type="button"
            variant="primary"
            onClick={() => {
              reset();
              void router.invalidate();
            }}
          >
            <RotateCcw className="h-4 w-4" />
            Try again
          </Button>
          <Link
            to="/"
            className="inline-flex h-10 items-center justify-center rounded-full border border-border-strong bg-panel px-5 text-sm font-semibold text-ink-1 transition-colors hover:bg-panel-2"
          >
            Return home
          </Link>
        </div>
      </main>
    </div>
  );
}
