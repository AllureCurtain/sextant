import { defineSiteConfig } from "./schema";

/** Edit this file when adopting the template. Everything here is public. */
export const siteConfig = defineSiteConfig({
  homepage: "template",
  brand: {
    name: "Sextant",
    tagline: "Open-source Agent-Native Cloudflare SaaS & Astro starter",
    logoLight: null,
    logoDark: null,
  },
  appearance: { defaultTheme: "system" },
  i18n: {
    defaultLocale: "en",
    locales: ["en", "es", "fr"],
  },
  seo: {
    allowAiRetrieval: true,
    saasDescription:
      "MIT-licensed open-source TanStack Start + Hono SaaS starter for Cloudflare Workers with Better Auth, Stripe or Paykeel (Creem, Alipay V3, WeChat Pay V3), FIFO credits, Admin Control Plane, Dual MCP, OpenAPI 3.1, Workers AI, D1 or PostgreSQL, and an independent Astro SEO/GEO site.",
    contentDescription:
      "Compare Cloudflare SaaS starters, choose D1 or PostgreSQL, deploy TanStack Start and Astro independently on Workers, and set up optional Ghost publishing and search discovery.",
    saasImage: "/og-image.png",
    contentImage: "/og-image.png",
    saasIcon: null,
    contentIcon: "/favicon.svg",
  },
  contact: {
    email: null,
    securityEmail: null,
    github: "https://github.com/AllureCurtain/sextant",
    discord: null,
  },
  social: [],
  blog: { enabled: true, pageSize: 2 },
  content: {
    title: "Choose and deploy the Sextant Cloudflare SaaS starter",
    metaTitle: "Cloudflare SaaS Starter Guides | Sextant",
    origin: "https://guides.sextant.785777.xyz",
    description:
      "Compare Cloudflare SaaS starters, choose D1 or PostgreSQL, deploy the Astro content site and TanStack app independently, and configure optional services.",
    featuredId: "choose-sextant",
  },
  navigation: {
    public: [
      { to: "/docs", label: "Docs" },
      { to: "/pricing", label: "Pricing" },
      { to: "/blog", label: "Blog" },
      { to: "/showcase", label: "Showcase" },
      { to: "/tools", label: "Tools" },
      { to: "/changelog", label: "Changelog" },
    ],
    footer: [
      { to: "/roadmap", label: "Roadmap" },
      { to: "/waitlist", label: "Waitlist" },
      { to: "/tools", label: "Free tools" },
      { to: "/commits", label: "Commits" },
      { to: "/contact", label: "Contact" },
      { to: "/about", label: "About" },
      { to: "/privacy", label: "Privacy" },
      { to: "/terms", label: "Terms" },
      { to: "/cookies", label: "Cookies" },
    ],
    app: [
      { key: "dashboard", label: "Dashboard" },
      { key: "playground", label: "Playground" },
      { key: "settings", label: "Settings" },
      { key: "admin", label: "Admin" },
    ],
    account: [
      { key: "dashboard", label: "Dashboard" },
      { key: "profile", label: "Account settings" },
      { key: "billing", label: "Billing" },
    ],
    content: [
      { to: "/guides", label: "Guides" },
      { to: "/keywords", label: "Topics" },
      { to: "/search", label: "Search" },
      { to: "$saas", label: "Open app" },
    ],
    contentFooter: [
      { to: "/privacy", label: "Privacy" },
      { to: "/terms", label: "Terms" },
      { to: "/rss.xml", label: "RSS" },
    ],
  },
  // Presentation switches only; server permissions and provider setup are separate.
  widgets: {
    themeToggle: true,
    localeSwitcher: true,
    notifications: true,
    newsletter: true,
    waitlist: true,
    chat: true,
    contentAnalytics: true,
  },
});
