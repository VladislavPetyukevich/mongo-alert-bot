const TG_MAX = 4096;

export interface FormatMessageInput {
  db: string;
  collection: string;
  document: unknown;
  template?: string;
}

function defaultTemplate(): string {
  return "New document in {db}.{collection}:\n{document}";
}

/** Escape `{` and `}` not part of placeholders by doubling — only replaces exact tokens. */
export function formatAlertMessage(input: FormatMessageInput): string {
  const template = input.template?.trim() || defaultTemplate();
  let docJson: string;
  try {
    docJson = JSON.stringify(input.document, replacer, 2);
  } catch {
    docJson = "[Unserializable document]";
  }

  const placeholders: Record<string, string> = {
    db: input.db,
    collection: input.collection,
    document: docJson,
  };

  let out = template;
  for (const [key, val] of Object.entries(placeholders)) {
    out = out.split(`{${key}}`).join(val);
  }

  if (out.length <= TG_MAX) {
    return out;
  }

  const overhead = out.length - docJson.length;
  const budget = Math.max(0, TG_MAX - overhead - 50);
  const truncated =
    docJson.length <= budget ? docJson : `${docJson.slice(0, budget)}\n… [truncated]`;

  const withTruncated = template.replace("{document}", truncated);
  let finalOut = withTruncated;
  finalOut = finalOut.split("{db}").join(input.db);
  finalOut = finalOut.split("{collection}").join(input.collection);

  if (finalOut.length <= TG_MAX) {
    return finalOut;
  }
  return `${finalOut.slice(0, TG_MAX - 20)}\n… [truncated]`;
}

function replacer(_key: string, value: unknown): unknown {
  if (value != null && typeof value === "object") {
    const ctor = (value as { constructor?: { name?: string } }).constructor?.name;
    if (ctor === "ObjectId" && typeof (value as { toHexString?: () => string }).toHexString === "function") {
      return { $oid: (value as { toHexString: () => string }).toHexString() };
    }
    if (value instanceof Date) {
      return value.toISOString();
    }
    if (typeof (value as { toExtendedJSON?: () => unknown }).toExtendedJSON === "function") {
      try {
        return (value as { toExtendedJSON: () => unknown }).toExtendedJSON();
      } catch {
        return String(value);
      }
    }
  }
  return value;
}
