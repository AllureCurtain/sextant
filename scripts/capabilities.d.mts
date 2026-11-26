import type { DeploymentProfile } from "./deployment-profile.mjs";
export type ProjectPreset = "full" | "free-tool" | "subscription-saas" | "ai-credit";
export interface Capabilities {
  billing: boolean;
  credits: boolean;
  apiKeys: boolean;
  files: boolean;
  ai: boolean;
  cache: boolean;
  newsletter: boolean;
}
export const capabilities: Capabilities;
export const presetNames: readonly ProjectPreset[];
export function presetCapabilities(name: ProjectPreset): Capabilities;
export function requiredResources(caps: Capabilities): {
  files: boolean;
  jobs: boolean;
  kv: boolean;
  ai: boolean;
};
export function validateProfileCapabilities(profile: DeploymentProfile): void;

export function validateRuntimeBindings(config: unknown): void;
