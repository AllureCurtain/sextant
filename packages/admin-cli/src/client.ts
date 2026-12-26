import crypto from "node:crypto";

export const EXIT_CODES = {
  OK: 0,
  ERROR: 1,
  VALIDATION: 2,
  AUTH: 3,
  PENDING_APPROVAL: 4,
  CONFLICT: 5,
} as const;

export type ExitCode = (typeof EXIT_CODES)[keyof typeof EXIT_CODES];

export type QueryValue = string | number | boolean | null | undefined;

export interface AdminRequestOptions {
  query?: Record<string, QueryValue>;
  body?: unknown;
  idempotencyKey?: string;
  isMutation?: boolean;
  accept?: string;
}

export interface AdminResponse {
  status: number;
  data: unknown;
  contentType: string;
  exitCode: ExitCode;
  idempotencyKey: string | null;
}

export interface AdminClient {
  request(method: string, path: string, options?: AdminRequestOptions): Promise<AdminResponse>;
}

export interface CreateAdminClientOptions {
  baseUrl: string;
  apiKey: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export class CliError extends Error {
  readonly exitCode: ExitCode;
  readonly payload: unknown;

  constructor(message: string, exitCode: ExitCode = EXIT_CODES.ERROR, payload?: unknown) {
    super(message);
    this.name = "CliError";
    this.exitCode = exitCode;
    this.payload = payload;
  }
}

function extractErrorMessage(data: unknown, status: number): string {
  if (isRecord(data) && typeof data.error === "string" && data.error.length > 0) {
    return data.error;
  }
  if (typeof data === "string" && data.trim().length > 0) {
    return data.trim();
  }
  return `Admin request failed (HTTP ${status})`;
}

function withIdempotencyContext(data: unknown, idempotencyKey: string | null): unknown {
  if (!idempotencyKey) return data;
  if (isRecord(data)) {
    return { ...data, idempotencyKey };
  }
  return { error: data ?? null, idempotencyKey };
}

export function createAdminClient({
  baseUrl,
  apiKey,
  fetchImpl = fetch,
  timeoutMs = 20_000,
}: CreateAdminClientOptions): AdminClient {
  return {
    async request(
      method: string,
      path: string,
      options: AdminRequestOptions = {},
    ): Promise<AdminResponse> {
      const { query, body, idempotencyKey, isMutation, accept = "application/json" } = options;
      const upperMethod = method.toUpperCase();
      const mutation = isMutation ?? upperMethod !== "GET";

      const url = new URL(path, baseUrl);
      if (query) {
        for (const [key, value] of Object.entries(query)) {
          if (value !== undefined && value !== null && value !== "") {
            url.searchParams.set(key, String(value));
          }
        }
      }

      const headers: Record<string, string> = {
        Authorization: `Bearer ${apiKey}`,
        Accept: accept,
      };

      if (body !== undefined) {
        headers["Content-Type"] = "application/json";
      }

      let usedIdempotencyKey = idempotencyKey ?? null;
      const isDryRun = isRecord(body) && body.dryRun === true;
      if (mutation && !usedIdempotencyKey && !isDryRun) {
        usedIdempotencyKey = crypto.randomUUID();
      }
      if (mutation && usedIdempotencyKey) {
        headers["Idempotency-Key"] = usedIdempotencyKey;
      }

      let response: Response;
      try {
        response = await fetchImpl(url, {
          method: upperMethod,
          headers,
          body: body !== undefined ? JSON.stringify(body) : undefined,
          redirect: "error",
          signal: AbortSignal.timeout(timeoutMs),
        });
      } catch (err: unknown) {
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
      let data: unknown;
      if (contentType.includes("application/json")) {
        try {
          data = rawText.length > 0 ? (JSON.parse(rawText) as unknown) : null;
        } catch {
          data = rawText;
        }
      } else {
        data = rawText;
      }

      if (response.status === 202 && isRecord(data) && data.status === "pending_approval") {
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
