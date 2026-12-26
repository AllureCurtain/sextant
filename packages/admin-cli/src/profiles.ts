import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { CliError, EXIT_CODES } from "./client.ts";

export interface ResolvedAdminConfig {
  url: string;
  key: string;
  profile: string | null;
}

export interface ProfileSummary {
  name: string;
  url: string;
  default: boolean;
}

export interface ProfileListResult {
  defaultProfile: string | null;
  profiles: ProfileSummary[];
}

export interface ResolveConfigOptions {
  profileName?: string;
  env?: NodeJS.ProcessEnv;
  configPath?: string;
}

export interface ListProfilesOptions {
  env?: NodeJS.ProcessEnv;
  configPath?: string;
}

interface ProfileStore {
  defaultProfile: string | null;
  profiles: Record<string, unknown>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function defaultConfigPath(): string {
  return path.join(os.homedir(), ".config", "sextant", "admin.json");
}

export function validateAdminUrl(rawUrl: string): string {
  let base: URL;
  try {
    base = new URL(rawUrl);
  } catch {
    throw new CliError(
      "Set an HTTPS app origin or a local loopback development origin",
      EXIT_CODES.VALIDATION,
    );
  }
  const local =
    base.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname);
  if (
    (base.protocol !== "https:" && !local) ||
    base.username ||
    base.password ||
    base.pathname !== "/" ||
    base.search ||
    base.hash
  ) {
    throw new CliError(
      "Set an HTTPS app origin or a local loopback development origin (no path, query, hash, or credentials)",
      EXIT_CODES.VALIDATION,
    );
  }
  return base.origin;
}

function readProfileStore(resolvedPath: string): ProfileStore {
  let raw: string;
  try {
    raw = readFileSync(resolvedPath, "utf8");
  } catch (err: unknown) {
    if (isRecord(err) && err.code === "ENOENT") {
      return { defaultProfile: null, profiles: {} };
    }
    throw new CliError(`Unable to read config file: ${resolvedPath}`, EXIT_CODES.VALIDATION);
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    throw new CliError(`Invalid JSON in config file: ${resolvedPath}`, EXIT_CODES.VALIDATION);
  }

  if (!isRecord(parsed)) {
    throw new CliError(`Invalid config structure in: ${resolvedPath}`, EXIT_CODES.VALIDATION);
  }

  const profiles = isRecord(parsed.profiles) ? parsed.profiles : {};
  const defaultProfile = typeof parsed.defaultProfile === "string" ? parsed.defaultProfile : null;
  return { defaultProfile, profiles };
}

export function resolveConfig({
  profileName,
  env = process.env,
  configPath,
}: ResolveConfigOptions = {}): ResolvedAdminConfig {
  const resolvedPath = configPath ?? env.SEXTANT_ADMIN_CONFIG ?? defaultConfigPath();
  const store = readProfileStore(resolvedPath);

  const hasExplicitProfile = typeof profileName === "string" && profileName.length > 0;
  const selectedName = hasExplicitProfile ? profileName : (store.defaultProfile ?? null);
  if (hasExplicitProfile && !Object.prototype.hasOwnProperty.call(store.profiles, profileName)) {
    throw new CliError(`Profile "${profileName}" not found`, EXIT_CODES.VALIDATION);
  }

  const profileEntry = selectedName ? store.profiles[selectedName] : undefined;
  const profileUrl =
    isRecord(profileEntry) && typeof profileEntry.url === "string" ? profileEntry.url : "";
  const profileKey =
    isRecord(profileEntry) && typeof profileEntry.key === "string" ? profileEntry.key : "";

  let rawUrl: string;
  let apiKey: string;
  if (hasExplicitProfile) {
    rawUrl = profileUrl;
    apiKey = profileKey;
    if (!rawUrl || !apiKey) {
      throw new CliError(
        `Profile "${profileName}" must define both "url" and "key"`,
        EXIT_CODES.VALIDATION,
      );
    }
  } else {
    rawUrl = env.SEXTANT_ADMIN_URL || profileUrl;
    apiKey = env.SEXTANT_ADMIN_KEY || profileKey;
    if (!rawUrl || !apiKey) {
      throw new CliError(
        "Set SEXTANT_ADMIN_URL and SEXTANT_ADMIN_KEY or configure a profile in ~/.config/sextant/admin.json",
        EXIT_CODES.VALIDATION,
      );
    }
  }

  const url = validateAdminUrl(rawUrl);
  return {
    url,
    key: apiKey,
    profile: selectedName,
  };
}

export function listProfiles({
  env = process.env,
  configPath,
}: ListProfilesOptions = {}): ProfileListResult {
  const resolvedPath = configPath ?? env.SEXTANT_ADMIN_CONFIG ?? defaultConfigPath();
  const store = readProfileStore(resolvedPath);
  const profiles: ProfileSummary[] = Object.entries(store.profiles).map(([name, entry]) => ({
    name,
    url: isRecord(entry) && typeof entry.url === "string" ? entry.url : "",
    default: name === store.defaultProfile,
  }));
  return {
    defaultProfile: store.defaultProfile,
    profiles,
  };
}
