import { lookup } from "node:dns/promises";
import { request } from "node:https";
import { BlockList, isIP } from "node:net";

export const LIMITS = { pages: 6, origins: 2, redirects: 3, bytes: 1_048_576, timeoutMs: 10_000 };
const denied = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8],
  ["10.0.0.0", 8],
  ["100.64.0.0", 10],
  ["127.0.0.0", 8],
  ["169.254.0.0", 16],
  ["172.16.0.0", 12],
  ["192.0.0.0", 24],
  ["192.0.2.0", 24],
  ["192.88.99.0", 24],
  ["192.168.0.0", 16],
  ["198.18.0.0", 15],
  ["198.51.100.0", 24],
  ["203.0.113.0", 24],
  ["224.0.0.0", 3],
] as const)
  denied.addSubnet(address, prefix, "ipv4");
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");
for (const [address, prefix] of [
  ["2001::", 23],
  ["2001:db8::", 32],
  ["2002::", 16],
  ["3fff::", 20],
] as const)
  denied.addSubnet(address, prefix, "ipv6");

export function isPublicAddress(address: string): boolean {
  const family = isIP(address);
  if (family === 4) return !denied.check(address, "ipv4");
  // Only native global unicast: mapped IPv4, NAT64 and zone identifiers are excluded.
  return (
    family === 6 &&
    !address.includes("%") &&
    globalV6.check(address, "ipv6") &&
    !denied.check(address, "ipv6")
  );
}

export function publicUrl(value: string, origin?: string): URL {
  if (value.length > 2048) throw new Error("url-length-limit");
  let url: URL;
  try {
    url = new URL(value, origin);
  } catch {
    throw new Error("invalid-url");
  }
  const hostname = url.hostname.replace(/^\[|\]$/g, "");
  if (
    url.protocol !== "https:" ||
    url.port ||
    url.username ||
    url.password ||
    url.search ||
    url.hash ||
    hostname.endsWith(".") ||
    (origin && url.origin !== origin) ||
    (isIP(hostname)
      ? !isPublicAddress(hostname)
      : !hostname.includes(".") || /\.(localhost|local|internal|test|invalid)$/.test(hostname))
  )
    throw new Error("unsafe-or-out-of-scope-url");
  return url;
}

export async function resolvePublic(hostname: string, resolver = lookup) {
  const plain = hostname.replace(/^\[|\]$/g, "");
  const addresses = isIP(plain)
    ? [{ address: plain, family: isIP(plain) }]
    : await resolver(plain, { all: true });
  if (!addresses.length || addresses.some(({ address }) => !isPublicAddress(address)))
    throw new Error("non-public-dns");
  return addresses[0];
}

export type AuditResponse = {
  status: number;
  headers: Record<string, string>;
  body: string;
  url: string;
  redirects: number;
};
export type Transport = (
  url: URL,
  userAgent: string,
  signal: AbortSignal,
) => Promise<Omit<AuditResponse, "url" | "redirects">>;

const httpsTransport: Transport = async (url, userAgent, signal) => {
  const address = await resolvePublic(url.hostname);
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const req = request(
      url,
      {
        method: "GET",
        signal,
        agent: false,
        family: address.family,
        headers: {
          "user-agent": userAgent,
          accept: "text/html,application/xml,text/plain;q=0.9",
          "accept-encoding": "identity",
        },
        // Pin the validated DNS answer for this connection. TLS still validates the original hostname.
        lookup: (_hostname, _options, callback) => callback(null, address.address, address.family),
      },
      (response) => {
        const chunks: Buffer[] = [];
        let bytes = 0;
        response.on("data", (chunk: Buffer) => {
          bytes += chunk.length;
          if (bytes > LIMITS.bytes) {
            req.destroy(new Error("response-too-large"));
            return;
          }
          chunks.push(chunk);
        });
        response.on("error", reject);
        response.on("end", () => {
          const headers: Record<string, string> = {};
          for (const name of [
            "content-type",
            "content-encoding",
            "location",
            "x-robots-tag",
            "cf-mitigated",
          ])
            if (response.headers[name]) headers[name] = String(response.headers[name]);
          resolve({
            status: response.statusCode ?? 0,
            headers,
            body: Buffer.concat(chunks).toString("utf8"),
          });
        });
      },
    );
    req.on("error", reject);
    req.end();
  });
};

export async function fetchPublic(
  value: string,
  userAgent: string,
  transport: Transport = httpsTransport,
  timeoutMs = LIMITS.timeoutMs,
): Promise<AuditResponse> {
  let url = publicUrl(value);
  const origin = url.origin;
  const controller = new AbortController();
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller.abort();
      reject(new Error("request-timeout"));
    }, timeoutMs);
  });
  try {
    return await Promise.race([
      (async () => {
        for (let redirects = 0; redirects <= LIMITS.redirects; redirects++) {
          controller.signal.throwIfAborted();
          const response = await transport(url, userAgent, controller.signal);
          if (Buffer.byteLength(response.body) > LIMITS.bytes)
            throw new Error("response-too-large");
          if ([301, 302, 303, 307, 308].includes(response.status)) {
            if (!response.headers.location) throw new Error("redirect-without-location");
            url = publicUrl(new URL(response.headers.location, url).href, origin);
            continue;
          }
          if (
            response.headers["content-encoding"] &&
            response.headers["content-encoding"] !== "identity"
          )
            throw new Error("unsupported-content-encoding");
          return { ...response, url: url.href, redirects };
        }
        throw new Error("redirect-limit");
      })(),
      timeout,
    ]);
  } finally {
    clearTimeout(timer!);
  }
}
