import { publications } from "../data/publications";
import { publicationInventory } from "./publication";

// One validated inventory drives pages, redirects, metadata, search and discovery.
export const inventory = publicationInventory(publications);
