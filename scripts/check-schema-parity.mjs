#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Dual-Database Schema Parity Gate (`pnpm check:schema`).
 *
 * Parses `apps/saas/src/db/schema.ts` (D1 / SQLite) and
 * `apps/saas/src/db/postgres-schema.ts` (PostgreSQL) without external AST
 * dependencies and verifies that every exported table variable, SQL table
 * identifier, and column property key matches 1-to-1 across both engines.
 */

function stripComments(source) {
  let out = "";
  let inStr = null;
  let esc = false;
  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1];
    if (inStr) {
      out += ch;
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      inStr = ch;
      out += ch;
      continue;
    }
    if (ch === "/" && next === "/") {
      while (i < source.length && source[i] !== "\n") i += 1;
      out += "\n";
      continue;
    }
    if (ch === "/" && next === "*") {
      i += 2;
      while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) i += 1;
      i += 1;
      continue;
    }
    out += ch;
  }
  return out;
}

function extractTopLevelKeys(objectBody) {
  const keys = [];
  let depthParen = 0;
  let depthBrace = 0;
  let depthBracket = 0;
  let inStr = null;
  let esc = false;
  let tokenStart = 0;

  const flushEntry = (segment) => {
    const trimmed = segment.trim();
    if (!trimmed) return;
    const match = trimmed.match(/^([A-Za-z_$][A-Za-z0-9_$]*|"[^"]+"|'[^']+')\s*:/);
    if (match) {
      const rawKey = match[1];
      keys.push(rawKey.replace(/^['"]|['"]$/g, ""));
    }
  };

  for (let i = 0; i < objectBody.length; i += 1) {
    const ch = objectBody[i];
    if (inStr) {
      if (esc) esc = false;
      else if (ch === "\\") esc = true;
      else if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      inStr = ch;
      continue;
    }
    if (ch === "(") depthParen += 1;
    else if (ch === ")") depthParen -= 1;
    else if (ch === "{") depthBrace += 1;
    else if (ch === "}") depthBrace -= 1;
    else if (ch === "[") depthBracket += 1;
    else if (ch === "]") depthBracket -= 1;
    else if (ch === "," && depthParen === 0 && depthBrace === 0 && depthBracket === 0) {
      flushEntry(objectBody.slice(tokenStart, i));
      tokenStart = i + 1;
    }
  }
  flushEntry(objectBody.slice(tokenStart));
  return keys.sort();
}

export function extractSchemaTables(rawSource, builderName) {
  const source = stripComments(rawSource);
  const pattern = new RegExp(
    `export\\s+const\\s+(\\w+)\\s*=\\s*${builderName}\\(\\s*["']([^"']+)["']\\s*,\\s*\\{`,
    "g",
  );
  const tables = new Map();
  let match;
  while ((match = pattern.exec(source)) !== null) {
    const varName = match[1];
    const sqlName = match[2];
    const openBraceIdx = pattern.lastIndex - 1;
    let depth = 1;
    let inStr = null;
    let esc = false;
    let cursor = openBraceIdx + 1;
    while (cursor < source.length && depth > 0) {
      const ch = source[cursor];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === "\\") esc = true;
        else if (ch === inStr) inStr = null;
      } else if (ch === '"' || ch === "'" || ch === "`") {
        inStr = ch;
      } else if (ch === "{") {
        depth += 1;
      } else if (ch === "}") {
        depth -= 1;
      }
      cursor += 1;
    }
    const body = source.slice(openBraceIdx + 1, cursor - 1);

    const openParenIdx = source.indexOf("(", match.index);
    let parenDepth = 1;
    let callInStr = null;
    let callEsc = false;
    let callCursor = openParenIdx + 1;
    while (callCursor < source.length && parenDepth > 0) {
      const ch = source[callCursor];
      if (callInStr) {
        if (callEsc) callEsc = false;
        else if (ch === "\\") callEsc = true;
        else if (ch === callInStr) callInStr = null;
      } else if (ch === '"' || ch === "'" || ch === "`") {
        callInStr = ch;
      } else if (ch === "(") {
        parenDepth += 1;
      } else if (ch === ")") {
        parenDepth -= 1;
      }
      callCursor += 1;
    }
    const enableRls =
      parenDepth === 0 && /^\s*\.enableRLS\s*\(\s*\)/.test(source.slice(callCursor));

    tables.set(varName, {
      sqlName,
      columns: extractTopLevelKeys(body),
      enableRls,
    });
  }
  return tables;
}

export function compareSchemas(sqliteSource, pgSource) {
  const d1 = extractSchemaTables(sqliteSource, "sqliteTable");
  const pg = extractSchemaTables(pgSource, "pgTable");
  const issues = [];

  if (d1.size === 0) issues.push("No sqliteTable exports found in D1 schema.");
  if (pg.size === 0) issues.push("No pgTable exports found in PostgreSQL schema.");

  for (const [varName, d1Meta] of d1.entries()) {
    const pgMeta = pg.get(varName);
    if (!pgMeta) {
      issues.push(
        `Table export "${varName}" ("${d1Meta.sqlName}") exists in src/db/schema.ts (D1) but is missing from src/db/postgres-schema.ts.`,
      );
      continue;
    }
    if (d1Meta.sqlName !== pgMeta.sqlName) {
      issues.push(
        `Table "${varName}" uses SQL name "${d1Meta.sqlName}" in D1 vs "${pgMeta.sqlName}" in PostgreSQL.`,
      );
    }
    const missingInPg = d1Meta.columns.filter((c) => !pgMeta.columns.includes(c));
    const missingInD1 = pgMeta.columns.filter((c) => !d1Meta.columns.includes(c));
    if (missingInPg.length > 0) {
      issues.push(
        `Table "${varName}" ("${d1Meta.sqlName}") is missing columns in postgres-schema.ts: ${missingInPg.join(", ")}`,
      );
    }
    if (missingInD1.length > 0) {
      issues.push(
        `Table "${varName}" ("${d1Meta.sqlName}") is missing columns in schema.ts (D1): ${missingInD1.join(", ")}`,
      );
    }
  }

  for (const [varName, pgMeta] of pg.entries()) {
    if (!d1.has(varName)) {
      issues.push(
        `Table export "${varName}" ("${pgMeta.sqlName}") exists in src/db/postgres-schema.ts but is missing from src/db/schema.ts (D1).`,
      );
    }
    if (!pgMeta.enableRls) {
      issues.push(
        `Table "${varName}" ("${pgMeta.sqlName}") in postgres-schema.ts is missing .enableRLS().`,
      );
    }
  }

  return {
    ok: issues.length === 0,
    tableCount: d1.size,
    issues,
  };
}

export function checkWorkspaceSchemaParity(rootDir) {
  const d1Path = resolve(rootDir, "apps/saas/src/db/schema.ts");
  const pgPath = resolve(rootDir, "apps/saas/src/db/postgres-schema.ts");
  return compareSchemas(readFileSync(d1Path, "utf8"), readFileSync(pgPath, "utf8"));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
  const result = checkWorkspaceSchemaParity(root);
  if (!result.ok) {
    console.error("Dual-database schema parity check failed:");
    for (const issue of result.issues) {
      console.error(`  - ${issue}`);
    }
    process.exit(1);
  }
  console.log(
    `Dual-database schema parity verified: ${result.tableCount} tables and all columns match 1-to-1 across D1 (schema.ts) and PostgreSQL (postgres-schema.ts).`,
  );
}
