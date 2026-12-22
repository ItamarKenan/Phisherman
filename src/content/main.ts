// Runs inside the mail tab. It only reads the page, shows badges and talks to the service
// worker: no detection logic, no storage, no network calls and no access to the API key.

import { providerForHost, type Provider } from '../core/config/hosts.ts';
import {
  MAIL_PORT,
  PROTOCOL_VERSION,
  parseWorkerMessage,
  type AnalysisMessage,
  type MailTabMessage,
} from '../core/messages.ts';
import type { ScanResult } from '../core/types.ts';
import { markRow, pageLang } from './badge.ts';
import { findRows, readAccount, subjectCell, watchGmail } from './gmail.ts';
import { openMessageId, panelPlace, readOpenMessage } from './gmailMessage.ts';
import { showPanel } from './panel.ts';

const BATCH_SIZE = 100;

let port: chrome.runtime.Port | null = null;
const results = new Map<string, ScanResult>();
const analyses = new Map<string, AnalysisMessage>();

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

// The panels are put back after every change too.
function showPanels(provider: Provider): void {
  const lang = pageLang();
  for (const analysis of analyses.values()) {
    const place = panelPlace(analysis.messageId);
    if (!place) continue;
    const { messageId } = analysis;
    showPanel(place, analysis, lang, {
      report: (label) => send(provider, { type: 'REPORT', messageId, label }),
      trust: (trust) => send(provider, { type: 'SENDER', messageId, trust }),
    });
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
    } else if (message?.type === 'ANALYSIS') {
      // The full check of the opened message also decides the badge of its row,
      // unless the user said otherwise.
      const { threadId, score, reasons, userLabel } = message;
      let level = message.level;
      if (userLabel === 'safe') level = 'none';
      if (userLabel === 'phishing') level = 'danger';
      results.set(threadId, { threadId, score, level, reasons });
      analyses.set(message.messageId, message);
      showBadges();
      showPanels(provider);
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
          send(provider, {
            type: 'ROWS',
            rows: rows.slice(i, i + BATCH_SIZE),
            account: readAccount(),
          });
        }
      },
      () => {
        showBadges();
        showPanels(provider);
        checkOpenMessage(provider);
      },
    );
  }
}

start();
