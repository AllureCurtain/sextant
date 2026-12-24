const FORMULA_PREFIX = /^[=+\-@\t\r]/;
const RFC4180_SPECIAL = /[",\r\n]/;

/**
 * Formats an arbitrary cell value as an RFC 4180 CSV field while neutralizing
 * spreadsheet formula-injection prefixes (`=`, `+`, `-`, `@`, `\t`, `\r`).
 */
export function sanitizeCsvCell(value: unknown): string {
  if (value === null || value === undefined) {
    return "";
  }

  let text: string;
  if (typeof value === "string") {
    text = value;
  } else if (typeof value === "number" || typeof value === "boolean" || typeof value === "bigint") {
    text = String(value);
  } else if (value instanceof Date) {
    text = value.toISOString();
  } else {
    text = JSON.stringify(value) ?? "";
  }

  const neutralized = FORMULA_PREFIX.test(text) ? `'${text}` : text;

  if (RFC4180_SPECIAL.test(neutralized)) {
    return `"${neutralized.replaceAll('"', '""')}"`;
  }

  return neutralized;
}

/** Builds an RFC 4180 CSV document from an array of flat or sparse row objects. */
export function buildCsvContent(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) {
    return "";
  }

  const headerSet = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      headerSet.add(key);
    }
  }

  const headers = Array.from(headerSet);
  if (headers.length === 0) {
    return "";
  }

  const lines: string[] = [headers.map((header) => sanitizeCsvCell(header)).join(",")];

  for (const row of rows) {
    lines.push(headers.map((header) => sanitizeCsvCell(row[header])).join(","));
  }

  return lines.join("\r\n");
}

function triggerBrowserDownload(filename: string, content: string, mimeType: string): void {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    return;
  }

  const blob = new Blob([content], { type: mimeType });
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  link.rel = "noopener";
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

/** Downloads rows as a formula-safe UTF-8 CSV file in the browser. */
export function exportRowsToCsv(filename: string, rows: Record<string, unknown>[]): void {
  const safeName = filename.endsWith(".csv") ? filename : `${filename}.csv`;
  const csv = buildCsvContent(rows);
  triggerBrowserDownload(safeName, csv, "text/csv;charset=utf-8;");
}

/** Downloads rows as a pretty-printed UTF-8 JSON file in the browser. */
export function exportRowsToJson(filename: string, rows: Record<string, unknown>[]): void {
  const safeName = filename.endsWith(".json") ? filename : `${filename}.json`;
  const json = JSON.stringify(rows, null, 2);
  triggerBrowserDownload(safeName, json, "application/json;charset=utf-8;");
}
