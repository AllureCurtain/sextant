import { defineCapabilities } from "./capability-schema.ts";
/** Public build-time modules. Authentication and durable account email remain core. */
export const capabilities = defineCapabilities({
  billing: true,
  credits: true,
  apiKeys: true,
  files: true,
  ai: true,
  cache: true,
  newsletter: true,
});
