/**
 * English dictionary — the source of truth for message keys. Every other
 * locale file must satisfy this shape (enforced by `Messages = typeof en`).
 */
export const en = {
  nav: {
    blog: "Blog",
    docs: "Docs",
    changelog: "Changelog",
    showcase: "Showcase",
    tools: "Tools",
    commits: "Commits",
    pricing: "Pricing",
    login: "Log in",
    getStarted: "Get started",
  },
  home: {
    hero: {
      badge: "Open-source · MIT-licensed Cloudflare SaaS template",
      titleA: "Build your SaaS.",
      titleB: "Publish your content.",
      subtitle:
        "The open-source TanStack Start + Hono SaaS starter with an independent Astro content site. Ship on Cloudflare Workers with Better Auth, Stripe, Workers AI, and D1 or PostgreSQL.",
      getStarted: "Create your project",
      viewSource: "View source on GitHub",
      haveAccount: "Explore the hosted demo:",
      login: "Demo log in",
      socialProof:
        "100% MIT open source · Start locally in seconds with pnpm create sextant · No license fee.",
    },
  },
  common: {
    save: "Save",
    cancel: "Cancel",
    delete: "Delete",
    loading: "Loading…",
  },
};
