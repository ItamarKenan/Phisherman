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
import { showPanel } from './panel.ts';
import { SITES, watchPage, type Site } from './site.ts';

const BATCH_SIZE = 100;

let port: chrome.runtime.Port | null = null;
let site: Site = SITES.gmail;
const results = new Map<string, ScanResult>();
const analyses = new Map<string, AnalysisMessage>();

// Both sites redraw rows often, so badges are put back after every change.
function showBadges(): void {
  const lang = pageLang();
  for (const result of results.values()) {
    for (const row of site.findRows(result.threadId)) {
      const cell = site.subjectCell(row);
      if (cell) markRow(cell, result, lang);
    }
  }
}

// The panels are put back after every change too.
function showPanels(provider: Provider): void {
  const lang = pageLang();
  for (const analysis of analyses.values()) {
    const place = site.panelPlace(analysis.messageId);
    if (!place) continue;
    const { messageId } = analysis;
    showPanel(place, analysis, lang, {
      report: (label) => send(provider, { type: 'REPORT', messageId, label }),
      trust: (trust) => send(provider, { type: 'SENDER', messageId, trust }),
      samePerson: () => send(provider, { type: 'SAME_PERSON', messageId }),
    });
  }
}

let lastMessageId = '';

function checkOpenMessage(provider: Provider): void {
  const id = site.openMessageId();
  if (!id || id === lastMessageId) return;

  const message = site.readOpenMessage();
  if (!message) return;
  lastMessageId = id;
  send(provider, { type: 'MESSAGE', message, account: site.readAccount() });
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

  site = SITES[provider];

  try {
    port = connect(provider);
  } catch {
    return;
  }

  watchPage(
    site,
    (rows) => {
      for (let i = 0; i < rows.length; i += BATCH_SIZE) {
        send(provider, {
          type: 'ROWS',
          rows: rows.slice(i, i + BATCH_SIZE),
          account: site.readAccount(),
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

start();
