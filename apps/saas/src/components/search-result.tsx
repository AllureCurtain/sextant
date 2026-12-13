import { searchResultSchema } from "#/lib/ai-search";
export function SearchResult({ result }: { result: string }) {
  try {
    const data = searchResultSchema.parse(JSON.parse(result));
    return (
      <div className="space-y-3 text-sm">
        <p className="text-xs text-ink-3">
          Sources from {data.provider}. Review the linked pages; snippets may be incomplete or out
          of date.
        </p>
        {data.items.length === 0 ? (
          <p>No sources found. Try a different query.</p>
        ) : (
          <ol aria-label="Search sources" className="list-decimal space-y-4 pl-5">
            {data.items.map((item, index) => (
              <li key={`${index}:${item.url}`} className="break-words">
                <a
                  href={item.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium font-semibold text-ink-1 underline decoration-coral-500 underline-offset-4 transition-colors hover:text-coral-600 dark:hover:text-coral-500"
                >
                  {item.title}
                </a>
                <p className="mt-1 break-all text-xs text-ink-3">{new URL(item.url).hostname}</p>
                {item.description && (
                  <p className="mt-1 whitespace-pre-wrap text-ink-2">{item.description}</p>
                )}
              </li>
            ))}
          </ol>
        )}
      </div>
    );
  } catch {
    return (
      <p role="alert" className="text-sm text-ink-3">
        This saved search result cannot be displayed.
      </p>
    );
  }
}
