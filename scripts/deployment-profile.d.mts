export interface DeploymentProfile {
  version: 1;
  name: string;
  environment: "staging" | "production";
  database: "d1" | "postgres";
  origins: { saas: string; content: string | null };
  services: {
    payments: boolean;
    email: "test" | "resend" | "cloudflare";
    google: boolean | "preserve";
  };
  resources: { files: boolean; kv: boolean; jobs: boolean; ai: boolean };
  cron: { enabled: boolean; schedule: string };
  secretEnv: Record<string, string>;
}
export function cronSchedule(value: unknown): string;
export function deploymentProfile(input: unknown): DeploymentProfile;
export function profileVariables(profile: DeploymentProfile): Record<string, string>;
export function profileSecrets(
  profile: DeploymentProfile,
  env: Record<string, string | undefined>,
  existing: string[],
  priceVariables: string[],
): Record<string, string>;

export function legacyControls(prior: unknown): {
  google: boolean | "preserve";
  cron: { enabled: boolean; schedule: string };
};
