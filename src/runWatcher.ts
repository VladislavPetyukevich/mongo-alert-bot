import { MongoClient } from "mongodb";
import type { RunWatcherOptions, RunWatcherResult } from "./types.js";
import { runChangeStreamWatcher } from "./watcher/changeStreamWatcher.js";
import { runPollWatcher } from "./watcher/pollWatcher.js";
import { explainMissingReplicaSet } from "./config.js";
import { normalizeWatcherCollectionNames } from "./collectionNames.js";
import { resumeFileForCollection } from "./resumePath.js";

export async function runWatcher(options: RunWatcherOptions): Promise<RunWatcherResult> {
  const client = new MongoClient(options.mongoUri);
  await client.connect();

  const collectionNames = normalizeWatcherCollectionNames(options);

  const controller = new AbortController();
  if (options.signal) {
    if (options.signal.aborted) {
      controller.abort();
    } else {
      options.signal.addEventListener("abort", () => controller.abort(), { once: true });
    }
  }
  const signal = controller.signal;

  const pollIntervalMs = options.pollIntervalMs ?? 2000;
  const n = collectionNames.length;

  const tasks = collectionNames.map((collectionName) => {
    const coll = client.db(options.dbName).collection(collectionName);
    const resumeFile = resumeFileForCollection(options.resumeFile, collectionName, n);

    return options.usePoll
      ? runPollWatcher(coll, {
          dbName: options.dbName,
          collectionName,
          telegramToken: options.telegramToken,
          telegramChatId: options.telegramChatId,
          messageTemplate: options.messageTemplate,
          resumeFile,
          pollIntervalMs,
          timestampField: options.timestampField,
          signal,
        })
      : runChangeStreamWatcher(coll, {
          dbName: options.dbName,
          collectionName,
          telegramToken: options.telegramToken,
          telegramChatId: options.telegramChatId,
          messageTemplate: options.messageTemplate,
          signal,
        }).catch((err: unknown) => {
          throw new Error(explainMissingReplicaSet(err));
        });
  });

  const watcherPromise = Promise.all(tasks).then(() => {});

  let closed = false;
  const done = watcherPromise;

  return {
    done,
    close: async () => {
      if (closed) {
        return;
      }
      closed = true;
      controller.abort();
      await watcherPromise.catch(() => {});
      await client.close();
    },
  };
}
