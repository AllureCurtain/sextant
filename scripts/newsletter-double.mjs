import { createServer } from "node:http";

/** Loopback-only contact API double. Never sends email or calls a provider. */
export async function startNewsletterDouble() {
  const contacts = new Map(),
    controls = new Map();
  const server = createServer(async (request, response) => {
    const url = new URL(request.url, "http://127.0.0.1:3403");
    let text = "";
    for await (const chunk of request) text += chunk;
    const body = text ? JSON.parse(text) : {};
    const reply = (status, value) => {
      response.writeHead(status, { "Content-Type": "application/json" });
      response.end(JSON.stringify(value));
    };
    if (url.pathname === "/__test/control" && request.method === "POST") {
      const control = controls.get(body.email) ?? { failures: 0, delay: 0, calls: 0 };
      Object.assign(control, body);
      controls.set(body.email, control);
      return reply(200, { ok: true });
    }
    if (url.pathname === "/__test/contact") {
      const email = url.searchParams.get("email");
      return reply(200, { contact: contacts.get(email) ?? null, ...controls.get(email) });
    }
    const email =
      request.method === "POST" ? body.email : decodeURIComponent(url.pathname.split("/").at(-1));
    const control = controls.get(email) ?? { failures: 0, delay: 0, calls: 0 };
    controls.set(email, control);
    control.calls++;
    if (control.disconnect) {
      control.disconnect = false;
      request.socket.destroy();
      return;
    }
    const pauseDeadline = Date.now() + 15000;
    while (control.paused && Date.now() < pauseDeadline)
      await new Promise((resolve) => setTimeout(resolve, 50));
    if (control.paused) return reply(504, {});
    if (control.delay) await new Promise((resolve) => setTimeout(resolve, control.delay));
    if (control.failures > 0) {
      control.failures--;
      return reply(503, { private: "This provider error must never appear in application logs" });
    }
    if (url.pathname.startsWith("/api.resend.com/contacts")) {
      if (request.method === "PATCH" && !contacts.has(email)) return reply(404, {});
      contacts.set(email, { id: "fixture-contact", unsubscribed: body.unsubscribed });
      return reply(200, { id: "fixture-contact" });
    }
    reply(404, {});
  });
  await new Promise((resolve) => server.listen(3403, "127.0.0.1", resolve));
  return server;
}
