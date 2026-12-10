// Service worker. It can be stopped at any time, so everything it needs is kept in storage.

import {
  MAIL_PORT,
  PROTOCOL_VERSION,
  parseMailTabMessage,
  type WorkerMessage,
} from '../core/messages.ts';
import { rememberSender, scanRow } from '../core/scan.ts';
import type { InboxRow } from '../core/types.ts';
import { loadHistory, saveHistory } from './history.ts';
import { isTrustedMailTab } from './senderCheck.ts';

// Batches are handled one after another so two tabs never overwrite each other's history.
let queue = Promise.resolve();

async function scanRows(rows: InboxRow[], port: chrome.runtime.Port): Promise<void> {
  const history = await loadHistory();
  const now = Date.now();
  const flagged = [];

  for (const row of rows) {
    const result = scanRow(row, history);
    if (result.level !== 'none') flagged.push(result);
    rememberSender(history, row, now);
  }
  await saveHistory(history);

  if (flagged.length > 0) {
    const message: WorkerMessage = { type: 'RESULTS', results: flagged };
    try {
      port.postMessage(message);
    } catch {
      // The tab was closed while we were scanning.
    }
  }
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== MAIL_PORT) return;

  if (!isTrustedMailTab(port.sender, chrome.runtime.id)) {
    port.disconnect();
    return;
  }

  port.onMessage.addListener((raw: unknown) => {
    const message = parseMailTabMessage(raw);
    if (!message) return;

    if (message.type === 'HELLO') {
      port.postMessage({ type: 'HELLO_ACK', protocol: PROTOCOL_VERSION } satisfies WorkerMessage);
    } else if (message.type === 'ROWS') {
      queue = queue.then(() => scanRows(message.rows, port)).catch(console.error);
    }
  });
});
