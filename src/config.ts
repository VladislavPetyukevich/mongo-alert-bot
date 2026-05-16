import type { RunWatcherOptions } from "./types.js";
import { splitCsv } from "./collectionNames.js";

function pick(flag: string | undefined, envKey: string, label: string): string {
  const fromEnv = process.env[envKey]?.trim();
  const v = flag ?? fromEnv;
  if (!v) {
    throw new Error(`Missing ${label}: pass CLI flag or set ${envKey}`);
  }
  return v;
}

export interface CliFlagInput {
  uri?: string;
  db?: string;
  /** Single string and/or repeated flags; comma-separated entries allowed. */
  collection?: string | string[];
  telegramToken?: string;
  telegramChatId?: string;
  poll?: boolean;
  pollIntervalMs?: string;
  timestampField?: string;
  messageTemplate?: string;
  resumeFile?: string;
}

export interface ResolvedConfig extends Omit<RunWatcherOptions, "collectionNames" | "collectionName"> {
  collectionNames: string[];
}

export function resolveCollectionNamesFromCli(flags: CliFlagInput): string[] {
  const fromFlags: string[] = [];
  if (flags.collection != null) {
    if (Array.isArray(flags.collection)) {
      for (const x of flags.collection) {
        fromFlags.push(...splitCsv(String(x)));
      }
    } else {
      fromFlags.push(...splitCsv(flags.collection));
    }
  }
  if (fromFlags.length === 0) {
    const env = process.env.MONGODB_COLLECTION?.trim();
    if (env) {
      fromFlags.push(...splitCsv(env));
    }
  }
  const uniq = [...new Set(fromFlags.map((x) => x.trim()).filter(Boolean))];
  if (uniq.length === 0) {
    throw new Error(
      "Missing collection name(s): pass --collection (repeat or comma-separated) or set MONGODB_COLLECTION",
    );
  }
  return uniq;
}

export function resolveConfig(flags: CliFlagInput): ResolvedConfig {
  const mongoUri = pick(flags.uri, "MONGODB_URI", "MongoDB URI");
  const dbName = pick(flags.db, "MONGODB_DB", "database name");
  const collectionNames = resolveCollectionNamesFromCli(flags);
  const telegramToken = pick(flags.telegramToken, "TELEGRAM_BOT_TOKEN", "Telegram bot token");
  const telegramChatId = pick(flags.telegramChatId, "TELEGRAM_CHAT_ID", "Telegram chat id");

  let pollIntervalMs = 2000;
  if (flags.pollIntervalMs != null && flags.pollIntervalMs !== "") {
    const n = Number(flags.pollIntervalMs);
    if (!Number.isFinite(n) || n < 200) {
      throw new Error("--poll-interval-ms must be a number >= 200");
    }
    pollIntervalMs = Math.floor(n);
  }

  return {
    mongoUri,
    dbName,
    collectionNames,
    telegramToken,
    telegramChatId,
    usePoll: Boolean(flags.poll),
    pollIntervalMs,
    timestampField: flags.timestampField?.trim() || undefined,
    messageTemplate: flags.messageTemplate,
    resumeFile: flags.resumeFile?.trim() || undefined,
  };
}

export function explainMissingReplicaSet(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err);
  const lower = msg.toLowerCase();
  if (
    lower.includes("replicaset") ||
    lower.includes("replica set") ||
    lower.includes("changestream") ||
    lower.includes("change stream") ||
    lower.includes("not supported")
  ) {
    return `${msg}\n\nHint: Change streams require a replica set (e.g. MongoDB Atlas or a local replica set). Use --poll for standalone MongoDB.`;
  }
  return msg;
}
