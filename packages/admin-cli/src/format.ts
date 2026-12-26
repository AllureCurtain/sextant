const MAX_CELL_WIDTH = 48;
const COLLECTION_KEYS = [
  "rows",
  "users",
  "codes",
  "settings",
  "approvals",
  "operations",
  "profiles",
  "reports",
] as const;

export type OutputFormat = "json" | "table";

export interface FormatOutputOptions {
  format?: OutputFormat;
  isTTY?: boolean;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringifyCell(value: unknown): string {
  if (value === null || value === undefined) return "";
  let raw: string;
  if (typeof value === "string") {
    raw = value.replace(/\r?\n/g, " ");
  } else if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    raw = String(value);
  } else if (typeof value === "object") {
    raw = JSON.stringify(value) ?? "";
  } else {
    raw = "";
  }
  if (raw.length <= MAX_CELL_WIDTH) return raw;
  return `${raw.slice(0, MAX_CELL_WIDTH - 1)}…`;
}

function renderTable(rows: readonly unknown[], next: string | null): string {
  if (rows.length === 0) {
    return next ? `(empty)\nnext: ${next}` : "(empty)";
  }

  const normalized: Record<string, unknown>[] = rows.map((row) =>
    isRecord(row) ? row : { value: row },
  );
  const columns: string[] = [];
  const seen = new Set<string>();
  for (const row of normalized) {
    for (const key of Object.keys(row)) {
      if (!seen.has(key)) {
        seen.add(key);
        columns.push(key);
      }
    }
  }

  const widths = columns.map((col) => col.length);
  const matrix = normalized.map((row) =>
    columns.map((col, idx) => {
      const cell = stringifyCell(row[col]);
      if (cell.length > widths[idx]) widths[idx] = cell.length;
      return cell;
    }),
  );

  const header = columns.map((col, idx) => col.padEnd(widths[idx])).join("  ");
  const divider = widths.map((w) => "-".repeat(w)).join("  ");
  const body = matrix.map((cells) => cells.map((cell, idx) => cell.padEnd(widths[idx])).join("  "));
  const lines = [header, divider, ...body];
  if (next) lines.push(`next: ${next}`);
  return lines.join("\n");
}

export function formatOutput(
  data: unknown,
  { format, isTTY = false }: FormatOutputOptions = {},
): string {
  if (typeof data === "string") return data;
  const effectiveFormat: OutputFormat = format ?? (isTTY ? "table" : "json");
  if (effectiveFormat === "json") {
    return JSON.stringify(data, null, 2);
  }
  if (Array.isArray(data)) {
    return renderTable(data, null);
  }
  if (isRecord(data)) {
    for (const key of COLLECTION_KEYS) {
      const collection = data[key];
      if (Array.isArray(collection)) {
        return renderTable(collection, typeof data.next === "string" ? data.next : null);
      }
    }
    const kvRows = Object.entries(data).map(([key, value]) => ({ key, value }));
    return renderTable(kvRows, null);
  }
  if (data === null) return "null";
  if (data === undefined) return "undefined";
  if (typeof data === "number" || typeof data === "boolean" || typeof data === "bigint") {
    return String(data);
  }
  return JSON.stringify(data) ?? "";
}
