import { defineSiteConfig } from "../../packages/site-config/src/schema";

/** Public fixture for the two-app rebranding acceptance; never deploy this identity. */
export const northstarConfig = defineSiteConfig({
  brand: { name: "Northstar & Co", tagline: "A calmer place to plan your work" },
  seo: {
    saasDescription: "Plan your next release with Northstar.",
    contentDescription: "Practical guides for a calmer working week.",
    saasImage: null,
    contentImage: null,
    saasIcon: null,
    contentIcon: null,
  },
  contact: { email: null, securityEmail: null, github: null, discord: null },
  social: [
    { label: "Release videos", url: "https://www.youtube.com/@northstar-fixture" },
    { label: "Community updates", url: "https://bsky.app/profile/northstar-fixture.example.test" },
  ],
  navigation: {
    public: [
      { to: "/pricing", label: "Plans" },
      { to: "/docs", label: "Guides" },
    ],
    footer: [{ to: "/contact", label: "Support" }],
    app: [
      { key: "settings", label: "Your account" },
      { key: "dashboard", label: "Overview" },
      { key: "admin", label: "People" },
    ],
    account: [
      { key: "billing", label: "Your plan" },
      { key: "profile", label: "Your profile" },
    ],
    content: [
      { to: "$saas", label: "Workspace" },
      { to: "/search", label: "Find a guide" },
    ],
    contentFooter: [{ to: "/privacy", label: "Your privacy" }],
  },
  widgets: {
    themeToggle: false,
    notifications: false,
    newsletter: false,
    waitlist: false,
    chat: false,
    contentAnalytics: false,
  },
});
