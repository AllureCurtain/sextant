import { LEGACY_QUESTIONS } from "../data/legacy-questions";
import { KEYWORDS, type KeywordRow } from "../data/keywords";

/** Fail the build instead of silently losing an old published URL or its answer. */
export function legacyQuestionRedirects(
  rows: KeywordRow[] = KEYWORDS,
  registry: Record<string, readonly string[]> = LEGACY_QUESTIONS,
) {
  const redirects: { from: string; to: string }[] = [];
  const seen = new Set<string>();
  for (const [topic, slugs] of Object.entries(registry)) {
    const row = rows.find((entry) => entry.slug === topic);
    if (!row) throw new Error(`Missing legacy topic: ${topic}`);
    for (const slug of slugs) {
      const entry = row.faq.find((item) => item.slug === slug);
      const from = `/keywords/${topic}/questions/${slug}`;
      if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || seen.has(from))
        throw new Error(`Invalid or duplicate legacy question: ${from}`);
      if (!entry || entry.standalone)
        throw new Error(`Legacy answer missing or still standalone: ${from}`);
      seen.add(from);
      redirects.push({ from, to: `/keywords/${topic}/questions/#${slug}` });
    }
  }
  return redirects;
}
