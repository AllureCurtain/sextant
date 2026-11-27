import { publications } from "../data/publications";
import { ghostOverrides } from "../data/ghost-overrides";
import { publicationInventory } from "./publication";
import { ghostSettings, loadGhost } from "./ghost";

const settings = ghostSettings({
  CONTENT_SOURCE: import.meta.env.CONTENT_SOURCE,
  GHOST_URL: import.meta.env.GHOST_URL,
  GHOST_CONTENT_API_KEY: import.meta.env.GHOST_CONTENT_API_KEY,
  GHOST_ALLOW_EMPTY: import.meta.env.GHOST_ALLOW_EMPTY,
  PUBLIC_SITE_URL: import.meta.env.PUBLIC_SITE_URL,
  SEXTANT_CONTENT_TEST: import.meta.env.SEXTANT_CONTENT_TEST,
  GHOST_TEST_BASE_URL: import.meta.env.GHOST_TEST_BASE_URL,
});
const remote = settings ? await loadGhost(settings, ghostOverrides) : [];
const local = import.meta.env.CONTENT_SOURCE === "ghost" ? [] : publications;
// A fresh complete snapshot is required on every build. No stale or empty fallback.
export const inventory = publicationInventory([...local, ...remote]);
