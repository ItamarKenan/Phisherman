// Runs inside the mail tab. It only reads the page, shows badges and talks to the service
// worker: no detection logic, no storage, no network calls and no access to the API key.

import { providerForHost, type Provider } from '../core/config/hosts.ts';
import {
  MAIL_PORT,
  PROTOCOL_VERSION,
  parseWorkerMessage,
  type MailTabMessage,
} from '../core/messages.ts';
import type { ScanResult } from '../core/types.ts';
import { markRow, pageLang } from './badge.ts';
import { findRows, readAccount, subjectCell, watchGmail } from './gmail.ts';
import { openMessageId, readOpenMessage } from './gmailMessage.ts';

const BATCH_SIZE = 100;

let port: chrome.runtime.Port | null = null;
const results = new Map<string, ScanResult>();

// Gmail redraws rows often, so badges are put back after every change.
function showBadges(): void {
  const lang = pageLang();
  for (const result of results.values()) {
    for (const row of findRows(result.threadId)) {
      const cell = subjectCell(row);
      if (cell) markRow(cell, result, lang);
    }
  }
}

let lastMessageId = '';

function checkOpenMessage(provider: Provider): void {
  const id = openMessageId();
  if (!id || id === lastMessageId) return;

  const message = readOpenMessage();
  if (!message) return;
  lastMessageId = id;
  send(provider, { type: 'MESSAGE', message, account: readAccount() });
}

function connect(provider: Provider): chrome.runtime.Port {
  const newPort = chrome.runtime.connect({ name: MAIL_PORT });

  newPort.onMessage.addListener((raw: unknown) => {
    const message = parseWorkerMessage(raw);
    if (message?.type === 'HELLO_ACK') {
      document.documentElement.dataset.phisherman = 'ready';
    } else if (message?.type === 'RESULTS') {
      for (const result of message.results) results.set(result.threadId, result);
      showBadges();
    }
  });

  // The service worker can be stopped at any time. We reconnect on the next send.
  newPort.onDisconnect.addListener(() => {
    port = null;
    delete document.documentElement.dataset.phisherman;
  });

  newPort.postMessage({
    type: 'HELLO',
    protocol: PROTOCOL_VERSION,
    provider,
    pageLang: document.documentElement.lang.slice(0, 35),
  } satisfies MailTabMessage);

  return newPort;
}

function send(provider: Provider, message: MailTabMessage): void {
  try {
    port ??= connect(provider);
    port.postMessage(message);
  } catch {
    // The extension was reloaded or removed while this tab stayed open.
    port = null;
  }
}

function start(): void {
  const provider = providerForHost(location.hostname);
  if (!provider) return;

  try {
    port = connect(provider);
  } catch {
    return;
  }

  if (provider === 'gmail') {
    watchGmail(
      (rows) => {
        for (let i = 0; i < rows.length; i += BATCH_SIZE) {
          send(provider, { type: 'ROWS', rows: rows.slice(i, i + BATCH_SIZE) });
        }
      },
      () => {
        showBadges();
        checkOpenMessage(provider);
      },
    );
  }
}

start();
