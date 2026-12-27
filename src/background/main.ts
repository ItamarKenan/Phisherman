// Service worker. It can be stopped at any time, so everything it needs is kept in storage.

import {
  MAIL_PORT,
  PROTOCOL_VERSION,
  parseMailTabMessage,
  type AnalysisMessage,
  type WorkerMessage,
} from '../core/messages.ts';
import { providerForHost, type Provider } from '../core/config/hosts.ts';
import { levelOf, rememberSender, scanRow } from '../core/scan.ts';
import { needsConsent, type Settings } from '../core/settings.ts';
import type { MessageCheck } from '../core/rules.ts';
import type { Account, Analysis, InboxRow, OpenMessage, Trust, UserLabel } from '../core/types.ts';
import { askModel, checkOpen, keepAnalysis, keptAnalysis } from './analyse.ts';
import { linkAddresses, loadHistory, saveHistory, setTrust } from './history.ts';
import { isTrustedMailTab } from './senderCheck.ts';
import { loadSettings } from './settings.ts';
import { accountId, noteAccount, noteRows, rowScore, setLabel } from './stats.ts';

// Batches are handled one after another so two tabs never overwrite each other's history.
let queue = Promise.resolve();

// Model requests also go one at a time, in their own queue, so a slow answer does not hold up
// the inbox scans and two requests never update the budget or the saved answers together.
// The panel's buttons use this queue too, as they change the same saved results.
let modelQueue = Promise.resolve();

function providerOf(port: chrome.runtime.Port): Provider | null {
  return providerForHost(new URL(port.sender?.url ?? 'https://invalid').hostname);
}

// Whether protection is on for the mail site this tab shows.
function protects(settings: Settings, port: chrome.runtime.Port): boolean {
  const provider = providerOf(port);
  if (!settings.enabled || !provider) return false;
  return provider === 'gmail' ? settings.gmail : settings.outlook;
}

function finalMessage(analysis: Analysis): AnalysisMessage {
  return {
    type: 'ANALYSIS',
    threadId: analysis.threadId,
    messageId: analysis.messageId,
    final: true,
    score: analysis.score,
    level: analysis.level,
    reasons: analysis.reasons,
    status: analysis.llmStatus,
    ruleScore: analysis.ruleScore,
    modelScore: analysis.modelScore,
    explanation: analysis.llm?.explanation ?? '',
    evidence: analysis.llm?.evidence ?? [],
    redaction: analysis.redaction,
    userLabel: analysis.userLabel,
    trust: analysis.trust,
    samePerson: analysis.samePerson,
  };
}

// Rules first, shown at once. The model's answer follows.
async function openMessage(
  message: OpenMessage,
  account: Account,
  lang: 'he' | 'en',
  port: chrome.runtime.Port,
): Promise<void> {
  const settings = await loadSettings();
  const provider = providerOf(port);
  if (!protects(settings, port) || !provider) return;

  const startedAt = Date.now();
  const id = await accountId(account.email);
  await noteAccount(id, provider, account.email);
  const scoreInList = await rowScore(id, message.threadId);

  const showFirst = (check: MessageCheck) =>
    send(port, {
      type: 'ANALYSIS',
      threadId: check.threadId,
      messageId: message.messageId,
      final: false,
      score: check.score,
      level: levelOf(check.score, settings.sensitivity),
      reasons: check.reasons,
      status: null,
      ruleScore: check.ruleScore,
      modelScore: null,
      explanation: '',
      evidence: [],
      redaction: {},
      userLabel: null,
      trust: null,
      samePerson: false,
    });
  const { check, input, trust } = await checkOpen(message, account, lang, showFirst);
  const opened = { accountId: id, provider, rowScore: scoreInList, trust, startedAt };

  modelQueue = modelQueue
    .then(() => askModel(input, check, settings, opened))
    .then((analysis) => send(port, finalMessage(analysis)))
    .catch(console.error);
}

async function scanRows(rows: InboxRow[], account: Account, port: chrome.runtime.Port) {
  const settings = await loadSettings();
  const provider = providerOf(port);
  if (!protects(settings, port) || !provider) return;

  const history = await loadHistory();
  const now = Date.now();
  const results = [];

  for (const row of rows) {
    const result = scanRow(row, history);
    result.level = levelOf(result.score, settings.sensitivity);
    results.push(result);
    rememberSender(history, row, now);
  }
  await saveHistory(history);

  const flagged = results.filter((result) => result.level !== 'none');
  if (flagged.length > 0) send(port, { type: 'RESULTS', results: flagged });

  const id = await accountId(account.email);
  await noteAccount(id, provider, account.email);
  await noteRows(id, results, now);
}

// The user's own verdict on a message, from the panel.
async function report(messageId: string, label: UserLabel | null, port: chrome.runtime.Port) {
  const analysis = await keptAnalysis(messageId);
  if (!analysis) return;
  analysis.userLabel = label;
  await keepAnalysis(analysis);
  await setLabel(analysis.accountId, messageId, label);
  send(port, finalMessage(analysis));
}

// Trust or block the sender of a message. It counts from the next message on.
async function changeTrust(messageId: string, trust: Trust | null, port: chrome.runtime.Port) {
  const analysis = await keptAnalysis(messageId);
  if (!analysis || !analysis.senderEmail) return;
  await setTrust(analysis.senderEmail, trust);
  analysis.trust = trust;
  await keepAnalysis(analysis);
  send(port, finalMessage(analysis));
}

// The sender is the contact with the same name, writing from another address.
async function samePerson(messageId: string, port: chrome.runtime.Port) {
  const analysis = await keptAnalysis(messageId);
  const other = analysis?.reasons.find((r) => r.id === 'known-name-new-address')?.detail;
  if (!analysis || !other || !analysis.senderEmail) return;
  await linkAddresses(analysis.senderEmail, other);
  analysis.samePerson = true;
  await keepAnalysis(analysis);
  send(port, finalMessage(analysis));
}

function send(port: chrome.runtime.Port, message: WorkerMessage): void {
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
      const { rows, account } = message;
      queue = queue.then(() => scanRows(rows, account, port)).catch(console.error);
    } else if (message.type === 'MESSAGE') {
      const { account } = message;
      queue = queue
        .then(() => openMessage(message.message, account, lang, port))
        .catch(console.error);
    } else if (message.type === 'REPORT') {
      const { messageId, label } = message;
      modelQueue = modelQueue.then(() => report(messageId, label, port)).catch(console.error);
    } else if (message.type === 'SENDER') {
      const { messageId, trust } = message;
      modelQueue = modelQueue.then(() => changeTrust(messageId, trust, port)).catch(console.error);
    } else if (message.type === 'SAME_PERSON') {
      const { messageId } = message;
      modelQueue = modelQueue.then(() => samePerson(messageId, port)).catch(console.error);
    }
  });
});

chrome.action.onClicked.addListener(() => {
  void chrome.tabs.create({ url: chrome.runtime.getURL('src/pages/dashboard.html') });
});

// The welcome page asks for consent on install, and again when the consent text changes.
chrome.runtime.onInstalled.addListener(async () => {
  const settings = await loadSettings();
  if (needsConsent(settings)) {
    await chrome.tabs.create({ url: chrome.runtime.getURL('src/pages/welcome.html') });
  }
});
