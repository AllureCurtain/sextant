import { Outlet, createFileRoute } from "@tanstack/react-router";
import { SiteHeader } from "#/components/site-header";
import { DocsNav } from "#/components/docs-nav";

export const Route = createFileRoute("/docs")({ component: DocsLayout });

function DocsLayout() {
  return (
    <div className="flex min-h-screen flex-col bg-page">
      <SiteHeader />
      <main className="page-in mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
        <DocsNav mobile />
        <div className="grid gap-12 lg:grid-cols-[220px_1fr]">
          <aside className="hidden lg:block">
            <DocsNav />
          </aside>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
