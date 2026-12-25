import crypto from "node:crypto";

export const EXIT_CODES = {
  OK: 0,
  ERROR: 1,
  VALIDATION: 2,
  AUTH: 3,
  PENDING_APPROVAL: 4,
  CONFLICT: 5,
};

export class CliError extends Error {
  constructor(message, exitCode = EXIT_CODES.ERROR, payload = undefined) {
    super(message);
    this.name = "CliError";
    this.exitCode = exitCode;
    this.payload = payload;
  }
}

function extractErrorMessage(data, status) {
  if (data && typeof data === "object" && typeof data.error === "string" && data.error.length > 0) {
    return data.error;
  }
  if (typeof data === "string" && data.trim().length > 0) {
    return data.trim();
  }
  return `Admin request failed (HTTP ${status})`;
}

function withIdempotencyContext(data, idempotencyKey) {
  if (!idempotencyKey) return data;
  if (data && typeof data === "object" && !Array.isArray(data)) {
    return { ...data, idempotencyKey };
  }
  return { error: data ?? null, idempotencyKey };
}

export function createAdminClient({ baseUrl, apiKey, fetchImpl = fetch, timeoutMs = 20_000 }) {
  return {
    async request(method, path, options = {}) {
      const { query, body, idempotencyKey, isMutation, accept = "application/json" } = options;
      const upperMethod = method.toUpperCase();
      const mutation = isMutation ?? upperMethod !== "GET";

      const url = new URL(path, baseUrl);
      if (query && typeof query === "object") {
        for (const [key, value] of Object.entries(query)) {
          if (value !== undefined && value !== null && value !== "") {
            url.searchParams.set(key, String(value));
          }
        }
      }

      const headers = {
        Authorization: `Bearer ${apiKey}`,
        Accept: accept,
      };

      if (body !== undefined) {
        headers["Content-Type"] = "application/json";
      }

      let usedIdempotencyKey = idempotencyKey ?? null;
      const isDryRun = Boolean(body && typeof body === "object" && body.dryRun === true);
      if (mutation && !usedIdempotencyKey && !isDryRun) {
        usedIdempotencyKey = crypto.randomUUID();
      }
      if (mutation && usedIdempotencyKey) {
        headers["Idempotency-Key"] = usedIdempotencyKey;
      }

      let response;
      try {
        response = await fetchImpl(url, {
          method: upperMethod,
          headers,
          body: body !== undefined ? JSON.stringify(body) : undefined,
          redirect: "error",
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err) {
        const message =
          err instanceof TypeError
            ? "Check the app origin and connection"
            : err instanceof Error
              ? err.message
              : "Network request failed";
        throw new CliError(
          message,
          EXIT_CODES.ERROR,
          withIdempotencyContext(undefined, usedIdempotencyKey),
        );
      }

      const contentType = response.headers.get("content-type") ?? "";
      const rawText = await response.text();
      let data;
      if (contentType.includes("application/json")) {
        try {
          data = rawText.length > 0 ? JSON.parse(rawText) : null;
        } catch {
          data = rawText;
        }
      } else {
        data = rawText;
      }

      if (
        response.status === 202 &&
        data &&
        typeof data === "object" &&
        data.status === "pending_approval"
      ) {
        return {
          status: 202,
          data,
          contentType,
          exitCode: EXIT_CODES.PENDING_APPROVAL,
          idempotencyKey: usedIdempotencyKey,
        };
      }

      if (response.ok) {
        return {
          status: response.status,
          data,
          contentType,
          exitCode: EXIT_CODES.OK,
          idempotencyKey: usedIdempotencyKey,
        };
      }

      const message = extractErrorMessage(data, response.status);
      const payload = withIdempotencyContext(data, usedIdempotencyKey);

      if (response.status === 401 || response.status === 403) {
        throw new CliError(message, EXIT_CODES.AUTH, payload);
      }
      if (response.status === 409) {
        throw new CliError(message, EXIT_CODES.CONFLICT, payload);
      }
      if (response.status === 400 || response.status === 422) {
        throw new CliError(message, EXIT_CODES.VALIDATION, payload);
      }
      throw new CliError(message, EXIT_CODES.ERROR, payload);
    },
  };
}
