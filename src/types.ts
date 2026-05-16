export type PollResumeState =
  | { mode: "oid"; lastObjectIdHex: string }
  | { mode: "ts"; field: string; lastValue: unknown; lastObjectIdHex?: string };

export interface RunWatcherOptions {
  mongoUri: string;
  dbName: string;
  /**
   * Collections to watch. Entries may be comma-separated tokens.
   * You may use `collectionName` instead for a single collection or CSV string.
   */
  collectionNames?: string[];
  /** Single collection or comma-separated list (merged with collectionNames if both are set). */
  collectionName?: string;
  telegramToken: string;
  telegramChatId: string;
  /** Use polling instead of change streams (works on standalone MongoDB). */
  usePoll?: boolean;
  pollIntervalMs?: number;
  /** When set with polling, tail by this field instead of `_id`. */
  timestampField?: string;
  /** Placeholders: `{db}`, `{collection}`, `{document}` */
  messageTemplate?: string;
  /** Persist polling cursor across restarts. With multiple collections, one file per collection is derived from this path. */
  resumeFile?: string;
  /** Abort stops watchers and closes the Mongo client. */
  signal?: AbortSignal;
}

export interface RunWatcherResult {
  /** Stops the watcher and closes the Mongo client. */
  close: () => Promise<void>;
  /** Resolves when the watcher finishes cleanly; rejects on fatal watcher errors. */
  done: Promise<void>;
}
