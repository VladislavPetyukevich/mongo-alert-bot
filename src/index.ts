export type { PollResumeState, RunWatcherOptions, RunWatcherResult } from "./types.js";
export { splitCsv, normalizeWatcherCollectionNames } from "./collectionNames.js";
export { resumeFileForCollection } from "./resumePath.js";
export {
  resolveCollectionNamesFromCli,
  resolveConfig,
  explainMissingReplicaSet,
  type CliFlagInput,
  type ResolvedConfig,
} from "./config.js";
export { runWatcher } from "./runWatcher.js";
export { formatAlertMessage } from "./message/formatMessage.js";
export { sendTelegramMessage, notifyNewDocument } from "./telegram/sendAlert.js";
export { runChangeStreamWatcher } from "./watcher/changeStreamWatcher.js";
export { runPollWatcher } from "./watcher/pollWatcher.js";
