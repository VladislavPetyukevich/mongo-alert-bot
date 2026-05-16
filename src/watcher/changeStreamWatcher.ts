import type { Collection } from "mongodb";
import { notifyNewDocument } from "../telegram/sendAlert.js";

export interface ChangeStreamWatcherOptions {
  dbName: string;
  collectionName: string;
  telegramToken: string;
  telegramChatId: string;
  messageTemplate?: string;
  signal: AbortSignal;
}

export async function runChangeStreamWatcher(
  collection: Collection,
  options: ChangeStreamWatcherOptions,
): Promise<void> {
  const pipeline = [{ $match: { operationType: "insert" as const } }];
  const stream = collection.watch(pipeline, { fullDocument: "required" });

  const onAbort = (): void => {
    void stream.close();
  };
  options.signal.addEventListener("abort", onAbort, { once: true });

  try {
    for await (const change of stream) {
      if (options.signal.aborted) {
        break;
      }
      if (change.operationType !== "insert") {
        continue;
      }
      const doc = change.fullDocument;
      if (!doc) {
        continue;
      }
      await notifyNewDocument({
        token: options.telegramToken,
        chatId: options.telegramChatId,
        db: options.dbName,
        collection: options.collectionName,
        document: doc,
        messageTemplate: options.messageTemplate,
      });
    }
  } finally {
    options.signal.removeEventListener("abort", onAbort);
    await stream.close().catch(() => {});
  }
}
