// Service worker. It can be stopped at any time, so everything it needs is kept in storage.

import {
  MAIL_PORT,
  PROTOCOL_VERSION,
  parseMailTabMessage,
  type WorkerMessage,
} from '../core/messages.ts';
import { providerForHost } from '../core/config/hosts.ts';
import { levelOf, rememberSender, scanRow } from '../core/scan.ts';
import { needsConsent, type Settings } from '../core/settings.ts';
import type { Account, InboxRow, OpenMessage, ScanResult } from '../core/types.ts';
import { askModel, checkOpen } from './analyse.ts';
import { loadHistory, saveHistory } from './history.ts';
import { isTrustedMailTab } from './senderCheck.ts';
import { loadSettings } from './settings.ts';

// Batches are handled one after another so two tabs never overwrite each other's history.
let queue = Promise.resolve();

// Model requests also go one at a time, in their own queue, so a slow answer does not hold up
// the inbox scans and two requests never update the budget or the saved answers together.
let modelQueue = Promise.resolve();

// Whether protection is on for the mail site this tab shows.
function protects(settings: Settings, port: chrome.runtime.Port): boolean {
  const host = new URL(port.sender?.url ?? 'https://invalid').hostname;
  const provider = providerForHost(host);
  if (!settings.enabled || !provider) return false;
  return provider === 'gmail' ? settings.gmail : settings.outlook;
}

// Rules first, shown at once. The model's answer follows.
async function openMessage(
  message: OpenMessage,
  account: Account,
  lang: 'he' | 'en',
  port: chrome.runtime.Port,
): Promise<void> {
  const settings = await loadSettings();
  if (!protects(settings, port)) return;

  const { check, input } = await checkOpen(message, account, lang);
  const { threadId, score, reasons } = check;
  sendResults([{ threadId, score, level: levelOf(score, settings.sensitivity), reasons }], port);

  modelQueue = modelQueue
    .then(() => askModel(input, check, settings))
    .then((final) =>
      sendResults([{ threadId, score: final.score, level: final.level, reasons }], port),
    )
    .catch(console.error);
}

async function scanRows(rows: InboxRow[], port: chrome.runtime.Port): Promise<void> {
  const settings = await loadSettings();
  if (!protects(settings, port)) return;

  const history = await loadHistory();
  const now = Date.now();
  const flagged = [];

  for (const row of rows) {
    const result = scanRow(row, history);
    result.level = levelOf(result.score, settings.sensitivity);
    if (result.level !== 'none') flagged.push(result);
    rememberSender(history, row, now);
  }
  await saveHistory(history);

  if (flagged.length > 0) sendResults(flagged, port);
}

function sendResults(results: ScanResult[], port: chrome.runtime.Port): void {
  const message: WorkerMessage = { type: 'RESULTS', results };
  try {
    port.postMessage(message);
  } catch {
    // The tab was closed while we were working.
  }
}

chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== MAIL_PORT) return;

  if (!isTrustedMailTab(port.sender, chrome.runtime.id)) {
    port.disconnect();
    return;
  }

  let lang: 'he' | 'en' = 'en';

  port.onMessage.addListener((raw: unknown) => {
    const message = parseMailTabMessage(raw);
    if (!message) return;

    if (message.type === 'HELLO') {
      lang = message.pageLang.startsWith('he') || message.pageLang.startsWith('iw') ? 'he' : 'en';
      port.postMessage({ type: 'HELLO_ACK', protocol: PROTOCOL_VERSION } satisfies WorkerMessage);
    } else if (message.type === 'ROWS') {
      queue = queue.then(() => scanRows(message.rows, port)).catch(console.error);
    } else if (message.type === 'MESSAGE') {
      const { account } = message;
      queue = queue
        .then(() => openMessage(message.message, account, lang, port))
        .catch(console.error);
    }
  });
});

// The welcome page asks for consent on install, and again when the consent text changes.
chrome.runtime.onInstalled.addListener(async () => {
  const settings = await loadSettings();
  if (needsConsent(settings)) {
    await chrome.tabs.create({ url: chrome.runtime.getURL('src/pages/welcome.html') });
  }
});
