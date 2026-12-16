// Service worker. It can be stopped at any time, so everything it needs is kept in storage.

import {
  MAIL_PORT,
  PROTOCOL_VERSION,
  parseMailTabMessage,
  type WorkerMessage,
} from '../core/messages.ts';
import { checkMessage, domainsToCheck } from '../core/rules.ts';
import { providerForHost } from '../core/config/hosts.ts';
import { levelOf, rememberSender, scanRow } from '../core/scan.ts';
import { needsConsent, type Settings } from '../core/settings.ts';
import type { InboxRow, OpenMessage, ScanResult } from '../core/types.ts';
import { loadHistory, saveHistory } from './history.ts';
import { domainAges } from './rdap/lookup.ts';
import { isTrustedMailTab } from './senderCheck.ts';
import { loadSettings } from './settings.ts';

// Batches are handled one after another so two tabs never overwrite each other's history.
let queue = Promise.resolve();

// Whether protection is on for the mail site this tab shows.
function protects(settings: Settings, port: chrome.runtime.Port): boolean {
  const host = new URL(port.sender?.url ?? 'https://invalid').hostname;
  const provider = providerForHost(host);
  if (!settings.enabled || !provider) return false;
  return provider === 'gmail' ? settings.gmail : settings.outlook;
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

// The open message is checked with everything we can see in it. For now its result replaces
// the badge of its row in the list; the panel next to the message comes with the Gemini step.
async function checkOpen(message: OpenMessage, port: chrome.runtime.Port): Promise<void> {
  const settings = await loadSettings();
  if (!protects(settings, port)) return;

  const ages = await domainAges(domainsToCheck(message));
  const history = await loadHistory();
  const result = checkMessage(message, history, ages);
  result.level = levelOf(result.score, settings.sensitivity);

  rememberSender(history, message, Date.now());
  await saveHistory(history);

  if (result.level !== 'none') sendResults([result], port);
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

  port.onMessage.addListener((raw: unknown) => {
    const message = parseMailTabMessage(raw);
    if (!message) return;

    if (message.type === 'HELLO') {
      port.postMessage({ type: 'HELLO_ACK', protocol: PROTOCOL_VERSION } satisfies WorkerMessage);
    } else if (message.type === 'ROWS') {
      queue = queue.then(() => scanRows(message.rows, port)).catch(console.error);
    } else if (message.type === 'MESSAGE') {
      queue = queue.then(() => checkOpen(message.message, port)).catch(console.error);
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
