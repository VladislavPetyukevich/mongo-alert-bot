import type { Collection, Document, Filter } from "mongodb";
import { ObjectId } from "mongodb";
import { notifyNewDocument } from "../telegram/sendAlert.js";
import { readResume, writeResume } from "./resumeStore.js";
import type { PollResumeState } from "../types.js";

export interface PollWatcherOptions {
  dbName: string;
  collectionName: string;
  telegramToken: string;
  telegramChatId: string;
  messageTemplate?: string;
  resumeFile?: string;
  pollIntervalMs: number;
  timestampField?: string;
  signal: AbortSignal;
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) {
      resolve();
      return;
    }
    const t = setTimeout(resolve, ms);
    signal.addEventListener(
      "abort",
      () => {
        clearTimeout(t);
        resolve();
      },
      { once: true },
    );
  });
}

async function initialOidCursor(coll: Collection<Document>): Promise<ObjectId> {
  const top = await coll.find().sort({ _id: -1 }).limit(1).next();
  const maxExisting = top?._id instanceof ObjectId ? top._id : undefined;
  const now = new ObjectId();
  if (!maxExisting) {
    return now;
  }
  return maxExisting > now ? maxExisting : now;
}

async function initialTsCursor(
  coll: Collection<Document>,
  field: string,
): Promise<{ lastValue: unknown; lastId?: ObjectId }> {
  const top = await coll
    .find({ [field]: { $exists: true } })
    .sort({ [field]: -1, _id: -1 })
    .limit(1)
    .next();
  if (!top) {
    return { lastValue: new Date(0), lastId: undefined };
  }
  return {
    lastValue: top[field],
    lastId: top._id instanceof ObjectId ? top._id : undefined,
  };
}

function reviveTsValue(raw: unknown): unknown {
  if (typeof raw === "string" && /^\d{4}-\d{2}-\d{2}T/.test(raw)) {
    const d = new Date(raw);
    if (!Number.isNaN(d.getTime())) {
      return d;
    }
  }
  return raw;
}

export async function runPollWatcher(
  collection: Collection<Document>,
  options: PollWatcherOptions,
): Promise<void> {
  const field = options.timestampField?.trim();
  const useTs = Boolean(field);

  let lastOid: ObjectId | undefined;
  let lastTsValue: unknown | undefined;
  let lastTsOid: ObjectId | undefined;
  let resumeApplied = false;

  if (options.resumeFile) {
    const saved = await readResume(options.resumeFile);
    if (saved?.mode === "oid" && !useTs) {
      lastOid = ObjectId.createFromHexString(saved.lastObjectIdHex);
      resumeApplied = true;
    } else if (saved?.mode === "ts" && useTs && saved.field === field) {
      lastTsValue = reviveTsValue(saved.lastValue);
      lastTsOid = saved.lastObjectIdHex
        ? ObjectId.createFromHexString(saved.lastObjectIdHex)
        : undefined;
      resumeApplied = true;
    }
  }

  if (!useTs) {
    if (!lastOid) {
      lastOid = await initialOidCursor(collection);
    }
  } else if (!resumeApplied) {
    const init = await initialTsCursor(collection, field!);
    lastTsValue = init.lastValue;
    lastTsOid = init.lastId;
  }

  const persist = async (state: PollResumeState): Promise<void> => {
    if (options.resumeFile) {
      await writeResume(options.resumeFile, state);
    }
  };

  while (!options.signal.aborted) {
    await sleep(options.pollIntervalMs, options.signal);
    if (options.signal.aborted) {
      break;
    }

    if (!useTs) {
      const filter: Filter<Document> = { _id: { $gt: lastOid! } };
      const batch = await collection.find(filter).sort({ _id: 1 }).limit(100).toArray();
      for (const doc of batch) {
        if (options.signal.aborted) {
          break;
        }
        await notifyNewDocument({
          token: options.telegramToken,
          chatId: options.telegramChatId,
          db: options.dbName,
          collection: options.collectionName,
          document: doc,
          messageTemplate: options.messageTemplate,
        });
        if (doc._id instanceof ObjectId) {
          lastOid = doc._id;
          await persist({ mode: "oid", lastObjectIdHex: lastOid.toHexString() });
        }
      }
    } else {
      const f = field!;
      const tv = lastTsValue!;
      const tie = lastTsOid;
      const filter: Filter<Document> =
        tie instanceof ObjectId
          ? ({
              $or: [{ [f]: { $gt: tv } }, { [f]: tv, _id: { $gt: tie } }],
            } as Filter<Document>)
          : ({ [f]: { $gt: tv } } as Filter<Document>);

      const batch = await collection
        .find(filter)
        .sort({ [f]: 1, _id: 1 })
        .limit(100)
        .toArray();

      for (const doc of batch) {
        if (options.signal.aborted) {
          break;
        }
        await notifyNewDocument({
          token: options.telegramToken,
          chatId: options.telegramChatId,
          db: options.dbName,
          collection: options.collectionName,
          document: doc,
          messageTemplate: options.messageTemplate,
        });
        lastTsValue = doc[f];
        lastTsOid = doc._id instanceof ObjectId ? doc._id : undefined;
        const state: PollResumeState = {
          mode: "ts",
          field: f,
          lastValue: lastTsValue,
          ...(lastTsOid ? { lastObjectIdHex: lastTsOid.toHexString() } : {}),
        };
        await persist(state);
      }
    }
  }
}
