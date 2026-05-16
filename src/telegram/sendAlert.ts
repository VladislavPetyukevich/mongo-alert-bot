import { formatAlertMessage } from "../message/formatMessage.js";

export interface SendTelegramParams {
  token: string;
  chatId: string;
  text: string;
}

export interface NotifyNewDocumentParams {
  token: string;
  chatId: string;
  db: string;
  collection: string;
  document: unknown;
  messageTemplate?: string;
}

export async function sendTelegramMessage(params: SendTelegramParams): Promise<void> {
  const url = `https://api.telegram.org/bot${encodeURIComponent(params.token)}/sendMessage`;
  const body = {
    chat_id: params.chatId,
    text: params.text,
    disable_web_page_preview: true,
  };

  const res = await fetch(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

  const data = (await res.json()) as { ok?: boolean; description?: string };
  if (!res.ok || data.ok !== true) {
    throw new Error(data.description ?? `Telegram HTTP ${res.status}`);
  }
}

export async function notifyNewDocument(params: NotifyNewDocumentParams): Promise<void> {
  const text = formatAlertMessage({
    db: params.db,
    collection: params.collection,
    document: params.document,
    template: params.messageTemplate,
  });
  await sendTelegramMessage({
    token: params.token,
    chatId: params.chatId,
    text,
  });
}
