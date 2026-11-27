import { createServer } from "node:http";
export async function startGrowthDouble() {
  const events = new Map();
  const deliveries = [];
  let fail = false;
  let attempts = 0;
  const server = createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    if (req.url === "/_events") {
      res.end(JSON.stringify({ events: [...events.values()], deliveries, attempts }));
      return;
    }
    if (req.url === "/_fail") {
      fail = true;
      res.end("{}");
      return;
    }
    if (req.url === "/_recover") {
      fail = false;
      res.end("{}");
      return;
    }
    if (req.url !== "/i/v0/e/") {
      res.statusCode = 404;
      res.end("{}");
      return;
    }
    let raw = "";
    for await (const chunk of req) raw += chunk;
    attempts++;
    if (fail) {
      res.statusCode = 503;
      res.end("{}");
      return;
    }
    const value = JSON.parse(raw);
    deliveries.push(value);
    events.set(value.uuid, value);
    res.end('{"status":1}');
  });
  await new Promise((resolve) => server.listen(3405, "127.0.0.1", resolve));
  return server;
}
