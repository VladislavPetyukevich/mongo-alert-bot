#!/usr/bin/env node
import { Command } from "commander";
import { runWatcher } from "./runWatcher.js";
import { resolveConfig, type CliFlagInput } from "./config.js";
import { splitCsv } from "./collectionNames.js";

function collectCollections(value: string, previous: string[] | undefined): string[] {
  return [...(previous ?? []), ...splitCsv(value)];
}

function optsToCliInput(opts: Record<string, unknown>): CliFlagInput {
  const rawCol = opts.collection;
  let collection: string | string[] | undefined;
  if (Array.isArray(rawCol)) {
    collection = rawCol.flatMap((x) => splitCsv(String(x)));
  } else if (rawCol != null && rawCol !== "") {
    collection = splitCsv(String(rawCol));
  }

  return {
    uri: opts.uri as string | undefined,
    db: opts.db as string | undefined,
    collection,
    telegramToken: opts.telegramToken as string | undefined,
    telegramChatId: opts.telegramChatId as string | undefined,
    poll: Boolean(opts.poll),
    pollIntervalMs:
      opts.pollIntervalMs != null && opts.pollIntervalMs !== ""
        ? String(opts.pollIntervalMs)
        : undefined,
    timestampField: opts.timestampField as string | undefined,
    messageTemplate: opts.messageTemplate as string | undefined,
    resumeFile: opts.resumeFile as string | undefined,
  };
}

async function main(): Promise<void> {
  const program = new Command();

  program
    .name("mongo-alert-bot")
    .description("Watch MongoDB collection(s) for new inserts and notify Telegram")
    .option("--uri <uri>", "MongoDB connection URI (or MONGODB_URI)")
    .option("--db <name>", "Database name (or MONGODB_DB)")
    .option(
      "--collection <names>",
      "Collection(s): repeat flag and/or comma-separated (or MONGODB_COLLECTION)",
      collectCollections,
      [],
    )
    .option("--telegram-token <token>", "Telegram bot token (or TELEGRAM_BOT_TOKEN)")
    .option("--telegram-chat-id <id>", "Telegram chat id (or TELEGRAM_CHAT_ID)")
    .option("--poll", "Use polling instead of change streams (standalone MongoDB)", false)
    .option("--poll-interval-ms <ms>", "Polling interval in milliseconds", "2000")
    .option(
      "--timestamp-field <name>",
      "With --poll, order/filter by this field instead of _id",
    )
    .option(
      "--message-template <text>",
      "Message template with {db}, {collection}, {document} placeholders",
    )
    .option(
      "--resume-file <path>",
      "Persist polling cursor between runs (poll mode); multiple collections get sibling files",
    )
    .showHelpAfterError("(use --help for usage)");

  program.action(async () => {
    const cfg = resolveConfig(optsToCliInput(program.opts()));

    const { close, done } = await runWatcher({
      mongoUri: cfg.mongoUri,
      dbName: cfg.dbName,
      collectionNames: cfg.collectionNames,
      telegramToken: cfg.telegramToken,
      telegramChatId: cfg.telegramChatId,
      usePoll: cfg.usePoll,
      pollIntervalMs: cfg.pollIntervalMs,
      timestampField: cfg.timestampField,
      messageTemplate: cfg.messageTemplate,
      resumeFile: cfg.resumeFile,
    });

    void done.catch((err: unknown) => {
      console.error(err instanceof Error ? err.message : err);
      void close().finally(() => process.exit(1));
    });

    const shutdown = (): void => {
      void close()
        .then(() => process.exit(0))
        .catch(() => process.exit(1));
    };

    process.on("SIGINT", shutdown);
    process.on("SIGTERM", shutdown);
  });

  await program.parseAsync(process.argv);
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
