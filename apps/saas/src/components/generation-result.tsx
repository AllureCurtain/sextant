import { SearchResult } from "./search-result";
import { ChatMarkdown } from "./playground/chat-markdown";
import { languageLabel, savedTranslation } from "#/lib/ai-translation";
import { SpeechResult } from "./speech-result";
import { decisionResultSchema, decisionTeams, taglinesResultSchema } from "#/lib/ai-results";
import type { GenerationTask } from "#/server/api";

const percent = (value: number) => `${(value * 100).toFixed(1)}%`;
export function GenerationResult({ task }: { task: GenerationTask }) {
  if (!task.result) return null;
  if (task.kind === "chat") return <ChatMarkdown content={task.result} />;
  if (task.kind === "search") return <SearchResult result={task.result} />;
  if (task.kind === "translate") {
    const result = savedTranslation(task.result);
    if (result)
      return (
        <div className="space-y-2">
          <p className="text-xs text-ink-3">
            {languageLabel(result.sourceLang)} → {languageLabel(result.targetLang)}
          </p>
          <p className="text-sm whitespace-pre-wrap text-ink-1">{result.text}</p>
        </div>
      );
  }
  if (task.kind === "speech") return <SpeechResult url={task.result} />;
  if (task.kind === "image" || task.kind === "edit-image")
    return (
      <div className="space-y-3">
        <img
          src={task.result}
          alt="Saved generated image"
          loading="lazy"
          className="max-h-96 max-w-full rounded-2xl border border-border object-contain"
        />
        <a
          href={task.result}
          className="text-sm font-semibold text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
          target="_blank"
          rel="noreferrer"
        >
          Open saved image
        </a>
      </div>
    );
  if (task.kind === "taglines" || task.kind === "decision") {
    try {
      const value: unknown = JSON.parse(task.result);
      if (task.kind === "taglines") {
        const { taglines } = taglinesResultSchema.parse(value);
        return (
          <ol aria-label="Five taglines" className="list-decimal space-y-2 pl-5 text-sm text-ink-1">
            {taglines.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ol>
        );
      }
      const { model, answers } = decisionResultSchema.parse(value);
      return (
        <div className="space-y-4 text-sm text-ink-1">
          <dl className="grid gap-3 sm:grid-cols-3">
            <div>
              <dt className="text-ink-3">Urgency probability</dt>
              <dd className="font-semibold tabular-nums">{percent(answers.urgent.noul)}</dd>
            </div>
            <div>
              <dt className="text-ink-3">Suggested team</dt>
              <dd className="font-semibold capitalize">{answers.team.choice}</dd>
            </div>
            <div>
              <dt className="text-ink-3">Severity score</dt>
              <dd className="font-semibold tabular-nums">
                {answers.severity.score.toFixed(2)} / 3
              </dd>
            </div>
          </dl>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <p className="mb-2 font-medium">Team probabilities</p>
              <ul className="space-y-1">
                {decisionTeams.map((team) => (
                  <li key={team} className="flex justify-between gap-4">
                    <span className="capitalize">{team}</span>
                    <span className="tabular-nums">
                      {percent(answers.team.probabilities[team])}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
            <div>
              <p className="mb-2 font-medium">Severity probabilities</p>
              <ul className="space-y-1">
                {Object.entries(answers.severity.legend).map(([level, label]) => (
                  <li key={level} className="flex justify-between gap-4">
                    <span>
                      {level} · {label}
                    </span>
                    <span className="tabular-nums">
                      {percent(
                        answers.severity.probabilities[
                          level as keyof typeof answers.severity.probabilities
                        ],
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
          <p className="text-xs text-ink-3">
            {model === "clef-flash" ? "Clef Flash" : "Clef"} model estimates. Review the ticket
            before taking action; these probabilities are not guarantees.
          </p>
        </div>
      );
    } catch {
      return (
        <p role="alert" className="text-sm text-ink-3">
          This saved result cannot be displayed. Contact support with the task ID: {task.id}.
        </p>
      );
    }
  }
  return <p className="text-sm whitespace-pre-wrap text-ink-1">{task.result}</p>;
}
