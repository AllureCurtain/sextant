import { expect, test } from "vitest";
import { generationRequestSchema } from "./api";
import { generationPayload, structuredGenerationResult } from "./generation-models";
import { TRANSLATION_LANGUAGES, savedTranslation } from "../lib/ai-translation";
test("all ten target languages accept explicit source or auto detection", () => {
  expect(TRANSLATION_LANGUAGES).toHaveLength(10);
  for (const [targetLang, label] of TRANSLATION_LANGUAGES) {
    const input = generationRequestSchema.parse({
      kind: "translate",
      text: "Hello",
      sourceLang: "auto",
      targetLang,
    });
    expect(JSON.stringify(generationPayload(input))).toContain(`into ${label}`);
  }
  expect(
    JSON.stringify(
      generationPayload({ kind: "translate", text: "Bonjour", sourceLang: "fr", targetLang: "en" }),
    ),
  ).toContain("from French into English");
  expect(
    JSON.stringify(generationPayload({ kind: "translate", text: "Bonjour", targetLang: "en" })),
  ).toContain("from its detected language");
});
test("invalid language pairs and unrelated controls fail before credits", () => {
  for (const input of [
    { kind: "translate", text: "Hello", sourceLang: "en", targetLang: "en" },
    { kind: "translate", text: "Hello", targetLang: "auto" },
    { kind: "translate", text: "Hello", sourceLang: "unknown", targetLang: "fr" },
    { kind: "translate", text: "Hello", targetLang: "it" },
    { kind: "chat", text: "Hello", targetLang: "fr" },
  ])
    expect(generationRequestSchema.safeParse(input).success).toBe(false);
});

test("saved translations retain the pair and older plain results remain readable", () => {
  const result = structuredGenerationResult(
    { kind: "translate", text: "Hello", sourceLang: "en", targetLang: "fr" },
    { response: "Bonjour" },
  );
  expect(savedTranslation(result)).toEqual({
    version: 1,
    sourceLang: "en",
    targetLang: "fr",
    text: "Bonjour",
  });
  expect(savedTranslation("An older plain translation")).toBeNull();
  expect(
    savedTranslation('{"version":1,"sourceLang":"en","targetLang":"bad","text":"hello"}'),
  ).toBeNull();
  expect(() =>
    structuredGenerationResult(
      { kind: "translate", text: "Hello", targetLang: "fr" },
      { response: "" },
    ),
  ).toThrow();
});
