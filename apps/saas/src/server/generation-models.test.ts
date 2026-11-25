import { expect, test } from "vitest";
import { generationRequestSchema } from "./api";
import {
  generationModel,
  generationPayload,
  structuredGenerationResult,
  TEXT_MODEL,
} from "./generation-models";

const decision = () => ({
  model: "clef",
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
      legend: { "0": "No impact", "1": "Minor", "2": "Major", "3": "Critical" },
      probabilities: { "0": 0, "1": 0, "2": 0.3, "3": 0.7 },
      confidence: 0.7,
    },
  },
  usage: { input_tokens: 100, output_tokens: 30 },
});
const taglines = {
  taglines: ["First tagline", "Second tagline", "Third tagline", "Fourth tagline", "Fifth tagline"],
};
test.each([
  { kind: "decision", text: "short" },
  { kind: "decision", text: "x".repeat(4001) },
  { kind: "taglines", text: "x".repeat(2001) },
  { kind: "taglines", text: " " },
  { kind: "decision", text: "A support ticket", decisionModel: "other" },
  { kind: "summarize", text: "source", decisionModel: "clef" },
])("rejects invalid input before any reservation: %j", (input) => {
  expect(generationRequestSchema.safeParse(input).success).toBe(false);
});
test("taglines request uses documented JSON mode and validates object or encoded results", () => {
  const input = { kind: "taglines" as const, text: "A launch tool" };
  expect(generationModel(input)).toBe(TEXT_MODEL);
  expect(generationPayload(input)).toMatchObject({
    response_format: { type: "json_schema", json_schema: { required: ["taglines"] } },
  });
  for (const response of [taglines, JSON.stringify(taglines)]) {
    expect(JSON.parse(structuredGenerationResult(input, { response }))).toEqual(taglines);
  }
  for (const response of [
    { taglines: ["Only one"] },
    { taglines: Array(5).fill("Repeated") },
    { taglines: ["x".repeat(161), ...taglines.taglines.slice(1)] },
    "not json",
    "x".repeat(4001),
  ]) {
    expect(() => structuredGenerationResult(input, { response })).toThrow();
  }
});
test.each(["clef", "clef-flash"] as const)(
  "uses typed questions and exact selected model: %s",
  (decisionModel) => {
    const input = { kind: "decision" as const, text: "Checkout is failing", decisionModel };
    expect(generationModel(input)).toBe(`@cf/cloudflare/${decisionModel}`);
    expect(generationPayload(input)).toMatchObject({
      model: decisionModel,
      state: input.text,
      questions: {
        urgent: { type: "noul" },
        team: { type: "choice" },
        severity: { type: "score", criteria: ["No impact", "Minor", "Major", "Critical"] },
      },
    });
    const output = { ...decision(), model: decisionModel };
    const result = JSON.parse(structuredGenerationResult(input, output));
    expect(result.answers).toEqual(output.answers);
    expect(result).not.toHaveProperty("usage");
    expect(() => structuredGenerationResult(input, { ...output, model: "other" })).toThrow();
  },
);
test("rejects missing, out-of-range, inconsistent and foreign decision values", () => {
  const invalid = [
    decision(),
    decision(),
    decision(),
    decision(),
    decision(),
    decision(),
    decision(),
  ];
  invalid[0].answers.urgent.noul = -0.1;
  invalid[1].answers.team.probabilities.sales = 0.8;
  invalid[2].answers.team.choice = "billing";
  invalid[3].answers.severity.score = 1;
  invalid[4].answers.severity.legend["3"] = "Unknown";
  invalid[5].answers.team.confidence = NaN;
  invalid[6].model = "clef-flash";
  for (const output of [...invalid, {}, { answers: {} }])
    expect(() =>
      structuredGenerationResult({ kind: "decision", text: "Checkout is failing" }, output),
    ).toThrow();
});
