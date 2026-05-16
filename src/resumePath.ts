import { basename, dirname, extname, join } from "node:path";

/** Single resume path unchanged; multiple collections use one file each. If the basename stem ends with `.resume`, the collection is inserted before that suffix (e.g. `poll.resume.json` → `poll.events.resume.json`). Otherwise `{stem}.{collection}{ext}`. */
export function resumeFileForCollection(
  resumeFile: string | undefined,
  collectionName: string,
  collectionCount: number,
): string | undefined {
  if (!resumeFile) {
    return undefined;
  }
  if (collectionCount <= 1) {
    return resumeFile;
  }
  const dir = dirname(resumeFile);
  const ext = extname(resumeFile);
  const stem = ext ? basename(resumeFile, ext) : basename(resumeFile);
  const safeCol = collectionName.replace(/[^a-zA-Z0-9_-]+/g, "_");
  const suffix = ".resume";
  if (stem.endsWith(suffix) && stem.length > suffix.length) {
    const prefix = stem.slice(0, -suffix.length);
    return join(dir, `${prefix}.${safeCol}${suffix}${ext || ".json"}`);
  }
  return join(dir, `${stem}.${safeCol}${ext || ".json"}`);
}
