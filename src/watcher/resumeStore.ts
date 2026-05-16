import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import type { PollResumeState } from "../types.js";

export async function readResume(path: string): Promise<PollResumeState | undefined> {
  try {
    const raw = await readFile(path, "utf8");
    const parsed = JSON.parse(raw) as PollResumeState;
    if (parsed.mode === "oid" && typeof parsed.lastObjectIdHex === "string") {
      return parsed;
    }
    if (
      parsed.mode === "ts" &&
      typeof parsed.field === "string" &&
      "lastValue" in parsed &&
      (parsed.lastObjectIdHex === undefined || typeof parsed.lastObjectIdHex === "string")
    ) {
      return parsed;
    }
  } catch (err: unknown) {
    const code = (err as { code?: string }).code;
    if (code === "ENOENT") {
      return undefined;
    }
    throw err;
  }
  return undefined;
}

export async function writeResume(path: string, state: PollResumeState): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, `${JSON.stringify(state, null, 2)}\n`, "utf8");
}
