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
      badge: "MIT-licensed Cloudflare SaaS template",
      titleA: "Build your SaaS.",
      titleB: "Publish your content.",
      subtitle:
        "An open-source starter with a TanStack Start SaaS app and an Astro content site. Deploy each independently on Cloudflare Workers, with D1 or PostgreSQL for the app.",
      getStarted: "Create your project",
      viewSource: "View source on GitHub",
      haveAccount: "Explore the hosted demo:",
      login: "Demo log in",
      socialProof:
        "No template purchase required. Hosting and optional providers have their own costs.",
    },
  },
  common: {
    save: "Save",
    cancel: "Cancel",
    delete: "Delete",
    loading: "Loading…",
  },
};
