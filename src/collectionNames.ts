/** Split comma-separated collection tokens (no whitespace-only entries). */
export function splitCsv(s: string): string[] {
  return s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);
}

/** Resolve unique collection names from programmatic options or CLI/env-derived lists. */
export function normalizeWatcherCollectionNames(options: {
  collectionNames?: string[];
  collectionName?: string;
}): string[] {
  const out: string[] = [];
  if (options.collectionNames?.length) {
    for (const c of options.collectionNames) {
      out.push(...splitCsv(c));
    }
  }
  if (options.collectionName?.trim()) {
    out.push(...splitCsv(options.collectionName));
  }
  const uniq = [...new Set(out.map((x) => x.trim()).filter(Boolean))];
  if (uniq.length === 0) {
    throw new Error(
      "Missing collection name(s): set collectionNames or collectionName",
    );
  }
  return uniq;
}
