import { createServer } from "node:http";
export async function startPaymentAlertDouble() {
  let mode = "success";
  let reference;
  const messages = [];
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 10000) {
        res.writeHead(413).end();
        return;
      }
    }
    res.setHeader("content-type", "application/json");
    if (req.url === "/control" && req.method === "POST") {
      const config = JSON.parse(raw);
      mode = config.mode;
      reference = config.reference;
      res.end("{}");
      return;
    }
    if (req.url === "/messages") {
      res.end(JSON.stringify({ messages }));
      return;
    }
    if (req.method !== "POST" || !req.url.startsWith("/discord.com/api/webhooks/")) {
      res.writeHead(404).end();
      return;
    }
    const body = JSON.parse(raw);
    const effectiveMode = reference && !body.content?.includes(reference) ? "success" : mode;
    if (effectiveMode === "limited") {
      res.writeHead(429).end("{}");
      return;
    }
    if (effectiveMode === "ambiguous") {
      res.writeHead(500).end("{}");
      return;
    }
    if (body.allowed_mentions?.parse?.length !== 0 || !req.url.endsWith("?wait=true")) {
      res.writeHead(400).end("{}");
      return;
    }
    messages.push(body);
    res.end(JSON.stringify({ id: String(messages.length) }));
  });
  await new Promise((done, reject) => {
    server.once("error", reject);
    server.listen(3404, "127.0.0.1", done);
  });
  return server;
}
