export function toStructuredObject(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return { result: value };
}

export function toolOk(body: unknown) {
  return {
    content: [{ type: "text" as const, text: JSON.stringify(body) }],
    structuredContent: toStructuredObject(body),
  };
}

export function toolError(message: string) {
  return {
    isError: true,
    content: [{ type: "text" as const, text: message }],
  };
}
