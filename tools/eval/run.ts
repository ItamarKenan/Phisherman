// Runs the extension's own engine on the labelled messages and writes one line per message
// with the score of each layer. eval/metrics.py turns the lines into the report.
//
//   npm run eval                      every folder in eval/data, rules and model
//   npm run eval -- written           only eval/data/written
//   npm run eval -- --no-model        without the model

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { buildPayload } from '../../src/core/llm/payload.ts';
import { PROMPT_VERSION, requestBody } from '../../src/core/llm/prompt.ts';
import { readAnswer, type Outcome } from '../../src/core/llm/validate.ts';
import { checkMessage, finalScore, type MessageCheck } from '../../src/core/rules.ts';
import {
  isKnown,
  LEARNING_SENDERS,
  normalizeName,
  scanRow,
  type History,
} from '../../src/core/scan.ts';
import type { Account, InboxRow, LlmAnswer, OpenMessage } from '../../src/core/types.ts';

interface Sample {
  id: string;
  label: 'phishing' | 'legit';
  lang: 'he' | 'en';
  set: string;
  source: string;
  split?: 'dev' | 'test';
  sender: { displayName: string; address: string };
  subject: string;
  bodyText: string;
  hiddenSegments: string[];
  links: { text: string; href: string }[];
  attachments: { fileName: string }[];
  domainAges?: Record<string, number>;
}

interface Contact {
  displayName: string;
  address: string;
}

const DATA = 'eval/data';
const OUT = 'eval/out';
const CACHE = `${OUT}/answers.json`;
const MODEL = process.env.VITE_GEMINI_MODEL || 'gemini-3.5-flash-lite';
const KEY = process.env.VITE_GEMINI_API_KEY ?? '';
const PAUSE = 5000; // between model calls, to stay under the free tier's limit per minute

const useModel = !process.argv.includes('--no-model');
const folders = process.argv.slice(2).filter((arg) => !arg.startsWith('--'));

function readLines(file: string): Sample[] {
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter((line) => line.trim() !== '')
    .map((line) => JSON.parse(line) as Sample);
}

// The mailbox the samples were sent to.
const ACCOUNTS: Record<Sample['lang'], Account> = {
  he: { name: 'דנה לוי', email: 'dana.levi@gmail.com' },
  en: { name: 'Dana Levi', email: 'dana.levi@gmail.com' },
};

// A user past the learning period, who already writes with the people in the contacts files.
function usedHistory(contacts: Contact[]): History {
  const history: History = { senders: {}, trust: {}, links: {} };
  for (let i = 0; i < LEARNING_SENDERS; i++) {
    history.senders[`sender${i}@example.org`] = { name: '', firstSeen: 0, firstThread: 'old' };
  }
  for (const contact of contacts) {
    history.senders[contact.address.toLowerCase()] = {
      name: normalizeName(contact.displayName),
      firstSeen: 0,
      firstThread: 'old',
    };
  }
  return history;
}

function rowOf(sample: Sample): InboxRow {
  return {
    threadId: sample.id,
    lastMessageId: sample.id,
    senderName: sample.sender.displayName,
    senderEmail: sample.sender.address.toLowerCase(),
    subject: sample.subject,
    snippet: sample.bodyText.replace(/\s+/g, ' ').slice(0, 120),
    attachments: sample.attachments.map((a) => a.fileName),
    unread: true,
  };
}

function messageOf(sample: Sample): OpenMessage {
  return {
    threadId: sample.id,
    messageId: sample.id,
    senderName: sample.sender.displayName,
    senderEmail: sample.sender.address.toLowerCase(),
    subject: sample.subject,
    body: sample.bodyText,
    hiddenText: sample.hiddenSegments.join('\n'),
    links: sample.links,
    attachments: sample.attachments.map((a) => a.fileName),
    headerText: `${sample.sender.displayName} <${sample.sender.address}>`,
    notice: '',
  };
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const answers: Record<string, LlmAnswer> = existsSync(CACHE)
  ? JSON.parse(readFileSync(CACHE, 'utf8'))
  : {};

async function askGemini(text: string, sent: { subject: string; body: string }): Promise<Outcome> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': KEY },
        body: requestBody(text),
      },
    ).catch(() => null);

    if (response?.ok) return readAnswer(await response.json(), sent);
    if (response && response.status !== 429 && response.status < 500) {
      return { status: 'failed_invalid', answer: null };
    }
    await sleep(30000); // over the limit or a server error: wait and try again
  }
  return { status: 'failed_network', answer: null };
}

async function modelAnswer(
  sample: Sample,
  message: OpenMessage,
  known: boolean,
  check: MessageCheck,
): Promise<{ outcome: Outcome; counts: Record<string, number>; ms: number | null }> {
  const skip = (status: Outcome['status'], counts = {}) => ({
    outcome: { status, answer: null },
    counts,
    ms: null,
  });
  if (!useModel || KEY === '') return skip('skipped_local_only');
  if (known && check.ruleScore === 0) return skip('skipped_known_clean');

  const payload = buildPayload({
    message,
    account: ACCOUNTS[sample.lang],
    lang: sample.lang,
    known,
    reasons: check.reasons,
    ages: sample.domainAges ?? {},
  });
  if ('blocked' in payload) return skip('failed_guard');
  const { counts } = payload;

  const hash = createHash('sha256')
    .update(`${MODEL}\n${PROMPT_VERSION}\n${payload.text}`)
    .digest('hex');
  const saved = answers[hash];
  if (saved) return { outcome: { status: 'cached', answer: saved }, counts, ms: null };

  const started = Date.now();
  const outcome = await askGemini(payload.text, payload);
  const ms = Date.now() - started;
  if (outcome.answer) {
    answers[hash] = outcome.answer;
    writeFileSync(CACHE, JSON.stringify(answers));
  }
  await sleep(PAUSE);
  return { outcome, counts, ms };
}

const files = readdirSync(DATA, { withFileTypes: true })
  .filter((entry) => entry.isDirectory() && (folders.length === 0 || folders.includes(entry.name)))
  .flatMap((entry) =>
    readdirSync(`${DATA}/${entry.name}`).map((f) => `${DATA}/${entry.name}/${f}`),
  );
const samples = files.filter((f) => f.endsWith('.jsonl')).flatMap(readLines);
const contacts = files
  .filter((f) => f.includes('/contacts'))
  .flatMap((f) => JSON.parse(readFileSync(f, 'utf8')) as Contact[]);

mkdirSync(OUT, { recursive: true });
const lines: string[] = [];
let done = 0;

for (const sample of samples) {
  const history = usedHistory(contacts);
  const message = messageOf(sample);
  const known = isKnown(history, message.senderEmail, message.threadId);

  const row = scanRow(rowOf(sample), history);
  const check = checkMessage(message, history, sample.domainAges ?? {});
  const { outcome, counts, ms } = await modelAnswer(sample, message, known, check);

  lines.push(
    JSON.stringify({
      id: sample.id,
      label: sample.label,
      lang: sample.lang,
      set: sample.set,
      source: sample.source,
      split: sample.split ?? null,
      l1: row.score,
      l1Reasons: row.reasons.map((r) => r.id),
      rules: check.score,
      ruleScore: check.ruleScore,
      floor: check.floor,
      reasons: check.reasons.map((r) => r.id),
      model: outcome.answer?.riskScore ?? null,
      confidence: outcome.answer?.confidence ?? null,
      injection: outcome.answer?.injectionSuspected ?? null,
      full: finalScore(check, outcome.answer),
      llmStatus: outcome.status,
      redaction: counts,
      ms,
    }),
  );
  done++;
  if (done % 10 === 0) console.log(`${done}/${samples.length}`);
}

writeFileSync(`${OUT}/predictions.jsonl`, lines.join('\n') + '\n');
console.log(`${samples.length} messages, model ${useModel && KEY !== '' ? MODEL : 'off'}`);
