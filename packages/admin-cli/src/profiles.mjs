import { readFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { CliError, EXIT_CODES } from "./client.mjs";

export function defaultConfigPath() {
  return path.join(os.homedir(), ".config", "sextant", "admin.json");
}

export function validateAdminUrl(rawUrl) {
  let base;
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

function readProfileStore(resolvedPath) {
  let raw;
  try {
    raw = readFileSync(resolvedPath, "utf8");
  } catch (err) {
    if (err && typeof err === "object" && err.code === "ENOENT") {
      return { defaultProfile: null, profiles: {} };
    }
    throw new CliError(`Unable to read config file: ${resolvedPath}`, EXIT_CODES.VALIDATION);
  }

  let parsed;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new CliError(`Invalid JSON in config file: ${resolvedPath}`, EXIT_CODES.VALIDATION);
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new CliError(`Invalid config structure in: ${resolvedPath}`, EXIT_CODES.VALIDATION);
  }

  const profiles =
    parsed.profiles && typeof parsed.profiles === "object" && !Array.isArray(parsed.profiles)
      ? parsed.profiles
      : {};
  const defaultProfile = typeof parsed.defaultProfile === "string" ? parsed.defaultProfile : null;
  return { defaultProfile, profiles };
}

export function resolveConfig({ profileName, env = process.env, configPath } = {}) {
  const resolvedPath = configPath ?? env.SEXTANT_ADMIN_CONFIG ?? defaultConfigPath();
  const store = readProfileStore(resolvedPath);

  const isExplicitProfile = Boolean(profileName);
  const selectedName = profileName ?? store.defaultProfile ?? null;
  if (isExplicitProfile && !Object.prototype.hasOwnProperty.call(store.profiles, profileName)) {
    throw new CliError(`Profile "${profileName}" not found`, EXIT_CODES.VALIDATION);
  }

  const profileEntry = selectedName ? store.profiles[selectedName] : undefined;
  const profileUrl =
    profileEntry && typeof profileEntry === "object" && typeof profileEntry.url === "string"
      ? profileEntry.url
      : "";
  const profileKey =
    profileEntry && typeof profileEntry === "object" && typeof profileEntry.key === "string"
      ? profileEntry.key
      : "";

  let rawUrl;
  let apiKey;
  if (isExplicitProfile) {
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

export function listProfiles({ env = process.env, configPath } = {}) {
  const resolvedPath = configPath ?? env.SEXTANT_ADMIN_CONFIG ?? defaultConfigPath();
  const store = readProfileStore(resolvedPath);
  const profiles = Object.entries(store.profiles).map(([name, entry]) => ({
    name,
    url: entry && typeof entry === "object" && typeof entry.url === "string" ? entry.url : "",
    default: name === store.defaultProfile,
  }));
  return {
    defaultProfile: store.defaultProfile,
    profiles,
  };
}
