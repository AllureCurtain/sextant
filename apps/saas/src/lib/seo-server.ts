import { createServerFn } from "@tanstack/react-start";
import { getEnv } from "../server/env";
import { configuredOrigin } from "./public-seo";

export const getSeoContext = createServerFn({ method: "GET" }).handler(() => ({
  origin: configuredOrigin(getEnv().PUBLIC_SITE_URL),
  noIndex: getEnv().NO_INDEX === "true",
}));
