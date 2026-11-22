import { createServer } from "node:http";
import { createHash, generateKeyPairSync, randomUUID, sign } from "node:crypto";

export const GOOGLE_TEST_CLIENT_ID = "sextant-local-google-client";
export const GOOGLE_TEST_CLIENT_SECRET = "sextant-local-google-secret";
export async function startGoogleDouble() {
  const base = "http://127.0.0.1:3401";
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = {
    ...publicKey.export({ format: "jwk" }),
    kid: "local-google-key",
    alg: "RS256",
    use: "sig",
  };
  const requests = new Map();
  const codes = new Map();
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, base);
    const json = (status, body) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(body));
    };
    const redirect = (url) => {
      response.writeHead(302, { Location: String(url) });
      response.end();
    };
    if (url.pathname === "/jwks") return json(200, { keys: [jwk] });
    if (url.pathname === "/authorize") {
      if (
        url.searchParams.get("client_id") !== GOOGLE_TEST_CLIENT_ID ||
        url.searchParams.get("redirect_uri") !== "http://localhost:3100/api/auth/callback/google" ||
        url.searchParams.get("code_challenge_method") !== "S256"
      )
        return json(400, { error: "invalid_request" });
      const state = url.searchParams.get("state");
      requests.set(state, Object.fromEntries(url.searchParams));
      response.writeHead(200, { "Content-Type": "text/html" });
      response.end(
        `<!doctype html><html lang="en"><title>Controlled Google consent</title><h1>Controlled Google consent</h1><form action="/approve" method="post"><input type="hidden" name="state" value="${state}"><button name="decision" value="allow">Allow test sign-in</button><button name="decision" value="deny">Deny test sign-in</button></form></html>`,
      );
      return;
    }
    let content = "";
    for await (const chunk of request) content += chunk;
    const params = new URLSearchParams(content);
    if (url.pathname === "/approve" && request.method === "POST") {
      const state = params.get("state");
      const flow = requests.get(state);
      requests.delete(state);
      if (!flow) return json(400, { error: "invalid_request" });
      const callback = new URL(flow.redirect_uri);
      callback.searchParams.set("state", state);
      if (params.get("decision") === "deny") callback.searchParams.set("error", "access_denied");
      else {
        const code = randomUUID();
        codes.set(code, { ...flow, fault: params.get("fault") });
        callback.searchParams.set("code", code);
      }
      return redirect(callback);
    }
    if (url.pathname === "/token" && request.method === "POST") {
      const code = params.get("code");
      const flow = codes.get(code);
      codes.delete(code);
      if (
        !flow ||
        params.get("client_id") !== GOOGLE_TEST_CLIENT_ID ||
        params.get("client_secret") !== GOOGLE_TEST_CLIENT_SECRET ||
        params.get("redirect_uri") !== flow.redirect_uri ||
        params.get("grant_type") !== "authorization_code" ||
        createHash("sha256")
          .update(params.get("code_verifier") ?? "")
          .digest("base64url") !== flow.code_challenge
      ) {
        return json(400, { error: "invalid_grant" });
      }
      const timestamp = Math.floor(Date.now() / 1000);
      const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
      const claims = {
        iss: flow.fault === "issuer" ? "https://foreign.example" : base,
        aud: flow.fault === "audience" ? "another-client" : GOOGLE_TEST_CLIENT_ID,
        sub: "local-google-subject",
        email: "google-fixture@example.test",
        email_verified: true,
        name: "Google Acceptance",
        iat: timestamp,
        exp: flow.fault === "expired" ? 1 : timestamp + 300,
        ...(flow.nonce ? { nonce: flow.nonce } : {}),
      };
      const unsigned = `${encode({ alg: "RS256", kid: jwk.kid })}.${encode(claims)}`;
      const signature =
        flow.fault === "signature"
          ? Buffer.alloc(256).toString("base64url")
          : sign("RSA-SHA256", Buffer.from(unsigned), privateKey).toString("base64url");
      return json(200, {
        access_token: randomUUID(),
        token_type: "Bearer",
        expires_in: 300,
        id_token: `${unsigned}.${signature}`,
      });
    }
    return json(404, { error: "not_found" });
  });
  await new Promise((done, reject) => {
    server.once("error", reject);
    server.listen(3401, "127.0.0.1", done);
  });
  return server;
}
