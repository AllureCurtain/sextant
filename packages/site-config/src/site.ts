import { defineSiteConfig } from "./schema";

/** Edit this file when adopting the template. Everything here is public. */
export const siteConfig = defineSiteConfig({
  homepage: "template",
  brand: {
    name: "Sextant",
    tagline: "Cloudflare-native outbound site template",
    logoLight: null,
    logoDark: null,
  },
  appearance: { defaultTheme: "system" },
  seo: {
    saasDescription:
      "Cloudflare-native SaaS starter: auth, Stripe billing, usage credits, API keys, and file storage wired up on Workers + D1 + R2.",
    contentDescription:
      "A Cloudflare-native template for outbound sites: a content/GEO site and a SaaS app in one repo.",
    saasImage: "/og-image.png",
    contentImage: null,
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
      { to: "$saas", label: "Open app" },
      { to: "/keywords", label: "Topics" },
      { to: "/guides", label: "Guides" },
      { to: "/search", label: "Search" },
    ],
    contentFooter: [
      { to: "/privacy", label: "Privacy" },
      { to: "/terms", label: "Terms" },
      { to: "/llms.txt", label: "llms.txt" },
    ],
  },
  // Presentation switches only; server permissions and provider setup are separate.
  widgets: {
    themeToggle: true,
    notifications: true,
    newsletter: true,
    waitlist: true,
    chat: true,
    contentAnalytics: true,
  },
});
