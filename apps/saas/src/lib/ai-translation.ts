import { z } from "zod";
export const TRANSLATION_LANGUAGES = [
  ["en", "English"],
  ["es", "Spanish"],
  ["fr", "French"],
  ["de", "German"],
  ["pt", "Portuguese"],
  ["ru", "Russian"],
  ["zh", "Chinese"],
  ["ja", "Japanese"],
  ["ko", "Korean"],
  ["ar", "Arabic"],
] as const;
export const translationLanguageSchema = z.enum([
  "en",
  "es",
  "fr",
  "de",
  "pt",
  "ru",
  "zh",
  "ja",
  "ko",
  "ar",
]);
export const sourceLanguageSchema = z.union([z.literal("auto"), translationLanguageSchema]);
export type TranslationLanguage = z.infer<typeof translationLanguageSchema>;
export type SourceLanguage = z.infer<typeof sourceLanguageSchema>;
export function languageLabel(code: SourceLanguage) {
  return code === "auto" ? "Auto-detect" : TRANSLATION_LANGUAGES.find(([key]) => key === code)![1];
}

export const translationResultSchema = z.object({
  version: z.literal(1),
  sourceLang: sourceLanguageSchema,
  targetLang: translationLanguageSchema,
  text: z.string().trim().min(1).max(32000),
});
export function savedTranslation(value: string) {
  try {
    const parsed = translationResultSchema.safeParse(JSON.parse(value));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}
