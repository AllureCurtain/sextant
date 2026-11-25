import { createServer } from "node:http";
export async function startAiDouble() {
  let calls = 0;
  const server = createServer(async (req, res) => {
    if (req.url === "/stats") {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ calls }));
      return;
    }
    if (req.url !== "/run" || req.method !== "POST") {
      res.writeHead(404).end();
      return;
    }
    let body = "";
    for await (const chunk of req) {
      body += chunk;
      if (body.length > 100000) {
        res.writeHead(413).end();
        return;
      }
    }
    const input = JSON.parse(body);
    calls++;
    const text = input.prompt ?? input.messages.at(-1).content;
    if (text.includes("FAIL_FIXTURE")) {
      res.writeHead(502).end();
      return;
    }
    if (text.includes("SLOW_FIXTURE")) await new Promise((done) => setTimeout(done, 1200));
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify(
        input.prompt
          ? { image: "/9j/2Q==" }
          : text.includes("EMPTY_FIXTURE")
            ? { response: "" }
            : { response: "Fixture summary: " + text.slice(0, 80) },
      ),
    );
  });
  await new Promise((done, reject) => {
    server.once("error", reject);
    server.listen(3402, "127.0.0.1", done);
  });
  return server;
}
