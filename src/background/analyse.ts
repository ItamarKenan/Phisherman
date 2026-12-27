// The full check of an opened message: rules first, then the language model when it is allowed
// and worth asking. The rules result is shown at once; the final one follows.

import { buildPayload, type PayloadInput } from '../core/llm/payload.ts';
import type { Outcome } from '../core/llm/validate.ts';
import { checkMessage, domainsToCheck, finalScore, type MessageCheck } from '../core/rules.ts';
import { isKnown, levelOf, rememberSender } from '../core/scan.ts';
import { geminiAllowed, needsConsent, type Settings } from '../core/settings.ts';
import type { Provider } from '../core/config/hosts.ts';
import { recordOf } from '../core/stats.ts';
import type { Account, Analysis, OpenMessage, Trust } from '../core/types.ts';
import { payloadHash, saveAnswer, savedAnswer } from './answers.ts';
import { leftToday, PER_DAY, takeRequest } from './gemini/budget.ts';
import { analyzeWording, geminiPaused } from './gemini/client.ts';
import { MODEL } from './gemini/key.ts';
import { loadHistory, saveHistory } from './history.ts';
import { domainAges } from './rdap/lookup.ts';
import { saveRecord } from './stats.ts';

const KEEP_ANALYSES = 50;

// Runs the rules and remembers the sender. Must run in the worker's queue, as it writes history.
// The rules without domain ages are ready at once and passed to showFirst; the lookups take longer.
export async function checkOpen(
  message: OpenMessage,
  account: Account,
  lang: 'he' | 'en',
  showFirst: (check: MessageCheck) => void,
): Promise<{ check: MessageCheck; input: PayloadInput; trust: Trust | null }> {
  const history = await loadHistory();
  const known = isKnown(history, message.senderEmail, message.threadId);
  showFirst(checkMessage(message, history, {}));

  const ages = await domainAges(domainsToCheck(message));
  const check = checkMessage(message, history, ages);

  rememberSender(history, message, Date.now());
  await saveHistory(history);

  const trust = history.trust?.[message.senderEmail] ?? null;
  return { check, input: { message, account, lang, known, reasons: check.reasons, ages }, trust };
}

type Answer = Outcome & { counts: Record<string, number> };

async function getAnswer(
  input: PayloadInput,
  check: MessageCheck,
  settings: Settings,
): Promise<Answer> {
  const skip = (status: Outcome['status'], counts = {}): Answer => ({
    status,
    answer: null,
    counts,
  });
  const { message } = input;

  if (needsConsent(settings)) return skip('skipped_no_consent');
  if (!geminiAllowed(settings)) return skip('skipped_local_only');
  // Mail from people the user already writes with, with no finding at all, is not sent anywhere.
  if (input.known && check.ruleScore === 0) return skip('skipped_known_clean');

  const payload = buildPayload(input);
  if ('blocked' in payload) return skip('failed_guard');
  const { counts } = payload;
  if (payload.body.length < 20 && message.links.length === 0 && message.attachments.length === 0) {
    return skip('skipped_empty', counts);
  }

  const hash = await payloadHash(MODEL, payload.text);
  const saved = await savedAnswer(hash);
  if (saved) return { status: 'cached', answer: saved, counts };

  // When the budget runs low, keep it for messages the rules have not already decided.
  if (geminiPaused()) return skip('skipped_budget', counts);
  if (check.floor >= 70 && (await leftToday()) < PER_DAY * 0.2)
    return skip('skipped_budget', counts);
  if (!(await takeRequest())) return skip('skipped_budget', counts);

  const outcome = await analyzeWording(payload.text, payload);
  if (outcome.answer) await saveAnswer(hash, outcome.answer);
  return { ...outcome, counts };
}

// Where the message was opened, for the dashboard record.
export interface Opened {
  accountId: string;
  provider: Provider;
  rowScore: number | null;
  trust: Trust | null;
  startedAt: number;
}

export async function askModel(
  input: PayloadInput,
  check: MessageCheck,
  settings: Settings,
  opened: Opened,
): Promise<Analysis> {
  const { status, answer, counts } = await getAnswer(input, check, settings);
  const score = finalScore(check, answer);

  const analysis: Analysis = {
    threadId: input.message.threadId,
    messageId: input.message.messageId,
    accountId: opened.accountId,
    senderEmail: input.message.senderEmail,
    trust: opened.trust,
    userLabel: null,
    samePerson: false,
    ruleScore: check.ruleScore,
    modelScore: answer?.riskScore ?? null,
    score,
    level: levelOf(score, settings.sensitivity),
    reasons: check.reasons,
    llmStatus: status,
    llm: answer,
    redaction: counts,
    analyzedAt: Date.now(),
  };
  const record = recordOf(
    analysis,
    opened.provider,
    opened.rowScore,
    Date.now() - opened.startedAt,
  );
  analysis.userLabel = await saveRecord(opened.accountId, record);
  await keepAnalysis(analysis);
  return analysis;
}

// The last results are kept in session storage (memory only), for the panel's buttons.
export async function keptAnalysis(messageId: string): Promise<Analysis | undefined> {
  const stored = await chrome.storage.session.get('analyses');
  return (stored.analyses as Record<string, Analysis> | undefined)?.[messageId];
}

export async function keepAnalysis(analysis: Analysis): Promise<void> {
  const stored = await chrome.storage.session.get('analyses');
  const analyses = (stored.analyses as Record<string, Analysis> | undefined) ?? {};
  analyses[analysis.messageId] = analysis;

  const ids = Object.keys(analyses).sort(
    (a, b) => analyses[a]!.analyzedAt - analyses[b]!.analyzedAt,
  );
  for (const id of ids.slice(0, Math.max(ids.length - KEEP_ANALYSES, 0))) delete analyses[id];
  await chrome.storage.session.set({ analyses });
}
