import { createServer } from "node:http";
import { readFileSync } from "node:fs";
export async function startAiDouble() {
  let calls = 0;
  const server = createServer(async (req, res) => {
    if (req.url === "/stats") {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify({ calls }));
      return;
    }
    if (!["/run", "/search"].includes(req.url) || req.method !== "POST") {
      res.writeHead(404).end();
      return;
    }
    const chunks = [];
    let bodyLength = 0;
    for await (const chunk of req) {
      chunks.push(chunk);
      bodyLength += chunk.length;
      if (bodyLength > 6000000) {
        res.writeHead(413).end();
        return;
      }
    }
    const body = Buffer.concat(chunks);
    let input;
    if (req.headers["content-type"]?.startsWith("multipart/form-data;")) {
      const form = await new Response(body, {
        headers: { "content-type": req.headers["content-type"] },
      }).formData();
      const source = form.get("input_image_0");
      if (
        form.get("width") !== "512" ||
        form.get("height") !== "512" ||
        (source && !(source instanceof File))
      ) {
        res.writeHead(400).end();
        return;
      }
      input = { prompt: form.get("prompt") };
    } else input = JSON.parse(body.toString());
    calls++;
    if (req.url === "/search") {
      if (
        !["ceramic", "exa", "linkup"].includes(input.provider) ||
        input.limit !== 5 ||
        !input.gatewayId
      ) {
        res.writeHead(400).end();
        return;
      }
      if (input.query.includes("PAYMENT_FIXTURE")) {
        res.writeHead(402).end();
        return;
      }
      if (input.query.includes("FAIL_FIXTURE")) {
        res.writeHead(502).end();
        return;
      }
      res.setHeader("Content-Type", "application/json");
      res.end(
        JSON.stringify({
          items: input.query.includes("EMPTY_FIXTURE")
            ? []
            : [
                {
                  url: input.query.includes("INVALID_FIXTURE")
                    ? "javascript:alert(1)"
                    : "https://developers.cloudflare.com/workers/",
                  title: "Cloudflare Workers",
                  description: "Build and deploy applications on Cloudflare.",
                },
              ],
          metadata: { requestId: "fixture" },
        }),
      );
      return;
    }

    const content = input.messages?.at(-1)?.content;
    const text =
      input.text ??
      input.state ??
      input.prompt ??
      (Array.isArray(content) ? content.find((part) => part.type === "text")?.text : content) ??
      "";
    if (text.includes("FAIL_FIXTURE")) {
      res.writeHead(502).end();
      return;
    }
    if (text.includes("SLOW_FIXTURE")) await new Promise((done) => setTimeout(done, 1200));
    if (input.encoding === "mp3") {
      res.setHeader("Content-Type", "audio/mpeg");
      res.end(
        text.includes("INVALID_FIXTURE")
          ? Buffer.from("not audio")
          : readFileSync(new URL("../tests/fixtures/speech.mp3", import.meta.url)),
      );
      return;
    }
    let structured;
    if (Array.isArray(content)) {
      if (
        !content.some(
          (part) =>
            part.type === "image_url" &&
            /^data:image\/(png|jpeg|webp);base64,/.test(part.image_url?.url),
        )
      ) {
        res.writeHead(400).end();
        return;
      }
      structured = {
        choices: [
          {
            finish_reason: text.includes("INVALID_FIXTURE") ? "length" : "stop",
            message: {
              role: "assistant",
              content: "A small teal sailboat sits on calm blue water.",
              refusal: null,
            },
          },
        ],
      };
    } else if (input.messages?.[0]?.content?.startsWith("Translate the source")) {
      structured = {
        response: text.includes("EMPTY_FIXTURE")
          ? ""
          : `Fixture translation: ${input.messages[0].content.split(". Return")[0]}`,
      };
    } else if (input.questions) {
      if (
        !["clef", "clef-flash"].includes(input.model) ||
        input.questions.team.type !== "choice" ||
        input.questions.severity.criteria.length !== 4
      ) {
        res.writeHead(400).end();
        return;
      }
      structured = {
        model: input.model,
        answers: {
          urgent: { type: "noul", noul: 0.95 },
          team: {
            type: "choice",
            choice: "technical",
            probabilities: { billing: 0.05, technical: 0.9, sales: 0.05 },
            confidence: 0.8,
          },
          severity: {
            type: "score",
            score: 2.7,
            legend: { 0: "No impact", 1: "Minor", 2: "Major", 3: "Critical" },
            probabilities: { 0: 0, 1: 0, 2: 0.3, 3: 0.7 },
            confidence: 0.7,
          },
        },
        usage: { input_tokens: 100, output_tokens: 30 },
      };
      if (text.includes("INVALID_FIXTURE")) structured.answers.team.probabilities.technical = 5;
    } else if (input.response_format) {
      structured = {
        response: {
          taglines: [
            "Ship your next idea.",
            "One small step to launch.",
            "Build once. Reach farther.",
            "Your product, ready to grow.",
            "From draft to live.",
          ],
        },
      };
      if (text.includes("INVALID_FIXTURE")) structured.response.taglines.pop();
    }
    res.setHeader("Content-Type", "application/json");
    res.end(
      JSON.stringify(
        structured ??
          (input.prompt
            ? {
                image: text.includes("INVALID_FIXTURE")
                  ? "/9j/2Q=="
                  : readFileSync(
                      new URL("../tests/fixtures/generated-image.jpg", import.meta.url),
                    ).toString("base64"),
              }
            : text.includes("EMPTY_FIXTURE")
              ? { response: "" }
              : { response: "Fixture summary: " + text.slice(0, 80) }),
      ),
    );
  });
  await new Promise((done, reject) => {
    server.once("error", reject);
    server.listen(3402, "127.0.0.1", done);
  });
  return server;
}
