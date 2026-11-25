import { z } from "zod";

export const decisionModels = ["clef", "clef-flash"] as const;
export const decisionTeams = ["billing", "technical", "sales"] as const;
export const severityLevels = ["No impact", "Minor", "Major", "Critical"] as const;
const probability = z.number().min(0).max(1);
const sumsToOne = (values: Record<string, number>) =>
  Math.abs(Object.values(values).reduce((sum, value) => sum + value, 0) - 1) < 0.01;

export const taglinesResultSchema = z.strictObject({
  taglines: z
    .array(z.string().trim().min(1).max(160))
    .length(5)
    .refine(
      (lines) => new Set(lines.map((line) => line.toLowerCase())).size === 5,
      "Expected five distinct taglines",
    ),
});
export const decisionResultSchema = z.object({
  model: z.enum(decisionModels),
  answers: z.object({
    urgent: z.object({ type: z.literal("noul"), noul: probability }),
    team: z
      .object({
        type: z.literal("choice"),
        choice: z.enum(decisionTeams),
        probabilities: z
          .strictObject({ billing: probability, technical: probability, sales: probability })
          .refine(sumsToOne),
        confidence: probability,
      })
      .refine(
        (answer) =>
          answer.probabilities[answer.choice] >=
          Math.max(...Object.values(answer.probabilities)) - 0.000001,
      ),
    severity: z
      .object({
        type: z.literal("score"),
        score: z.number().min(0).max(3),
        legend: z.strictObject({
          "0": z.literal(severityLevels[0]),
          "1": z.literal(severityLevels[1]),
          "2": z.literal(severityLevels[2]),
          "3": z.literal(severityLevels[3]),
        }),
        probabilities: z
          .strictObject({ "0": probability, "1": probability, "2": probability, "3": probability })
          .refine(sumsToOne),
        confidence: probability,
      })
      .refine(
        (answer) =>
          Math.abs(
            answer.score -
              Object.entries(answer.probabilities).reduce(
                (sum, [level, value]) => sum + Number(level) * value,
                0,
              ),
          ) < 0.02,
      ),
  }),
});
