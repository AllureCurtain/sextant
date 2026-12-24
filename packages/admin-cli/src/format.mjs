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
];

function stringifyCell(value) {
  if (value === null || value === undefined) return "";
  const raw =
    typeof value === "object" ? JSON.stringify(value) : String(value).replace(/\r?\n/g, " ");
  if (raw.length <= MAX_CELL_WIDTH) return raw;
  return `${raw.slice(0, MAX_CELL_WIDTH - 1)}…`;
}

function renderTable(rows, next) {
  if (rows.length === 0) {
    return next ? `(empty)\nnext: ${next}` : "(empty)";
  }

  const normalized = rows.map((row) =>
    row && typeof row === "object" && !Array.isArray(row) ? row : { value: row },
  );
  const columns = [];
  const seen = new Set();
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

export function formatOutput(data, { format, isTTY = false } = {}) {
  if (typeof data === "string") return data;
  const effectiveFormat = format ?? (isTTY ? "table" : "json");
  if (effectiveFormat === "json") {
    return JSON.stringify(data, null, 2);
  }
  if (Array.isArray(data)) {
    return renderTable(data, null);
  }
  if (data && typeof data === "object") {
    for (const key of COLLECTION_KEYS) {
      if (Array.isArray(data[key])) {
        return renderTable(data[key], typeof data.next === "string" ? data.next : null);
      }
    }
    const kvRows = Object.entries(data).map(([key, value]) => ({ key, value }));
    return renderTable(kvRows, null);
  }
  return String(data);
}
