import { capabilities, siteConfig } from "@sextant/site-config";

/** Match the full template showcase; focused presets use the product landing page. */
export const isTemplateSite =
  siteConfig.homepage !== "product" && Object.values(capabilities).every(Boolean);
