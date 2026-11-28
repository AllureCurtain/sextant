const allowed = new Set([
  "MIT",
  "ISC",
  "Apache-2.0",
  "BSD-2-Clause",
  "BSD-3-Clause",
  "0BSD",
  "MIT OR Apache-2.0",
  "(MIT OR Apache-2.0)",
]);

/** Exact declared expressions only: an unknown expression requires human review. */
export function licenseFailures(report, exceptions) {
  const approvals = new Map();
  for (const entry of exceptions) {
    const key = `${entry.name}@${entry.version}`;
    if (approvals.has(key) || !entry.license || !entry.notice || !entry.reason)
      throw new Error(`Invalid license exception: ${key}`);
    approvals.set(key, entry);
  }
  const failures = [];
  for (const [license, packages] of Object.entries(report)) {
    for (const entry of packages) {
      for (const version of entry.versions) {
        const key = `${entry.name}@${version}`;
        if (allowed.has(license)) continue;
        if (approvals.get(key)?.license !== license) failures.push(`${key}: ${license}`);
      }
    }
  }
  return failures;
}
