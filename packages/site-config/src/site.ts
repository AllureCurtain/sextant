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
      "Practical guides to publishing, search discovery and launching a product with Sextant.",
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
    title: "The Sextant guidebook",
    description: "Practical ideas for building, publishing and growing your product.",
    featuredId: "publish-useful-content",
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
    notifications: true,
    newsletter: true,
    waitlist: true,
    chat: true,
    contentAnalytics: true,
  },
});
