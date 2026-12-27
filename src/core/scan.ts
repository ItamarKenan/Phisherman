// First layer: checks a row of the inbox list before the message is opened.
// It only sees what the list shows (sender, subject, snippet, file names) and makes no network calls.

import {
  brandOwns,
  domainOf,
  hasForeignLetters,
  imitatedDomain,
  isUnder,
  mainDomain,
  topLevelDomain,
} from './domains.ts';
import {
  BRANDS,
  DANGEROUS_EXTENSIONS,
  DOCUMENT_EXTENSIONS,
  FREE_MAIL,
  MACRO_EXTENSIONS,
  ORG_WORDS,
  PRESSURE_WORDS,
  RISKY_TLDS,
  type Brand,
} from './lists.ts';
import type { Sensitivity } from './settings.ts';
import type { InboxRow, Level, Reason, ReasonId, ScanResult, Trust } from './types.ts';

// Addresses we saw in earlier rows. Names are stored already normalised.
export interface History {
  senders: Record<string, { name: string; firstSeen: number; firstThread?: string }>;
  // Senders the user trusted or blocked from the message panel.
  trust?: Record<string, Trust>;
  // Addresses the user said belong to the same person.
  links?: Record<string, string[]>;
}

// Findings about the sender's name and address. A trusted sender is not judged by these;
// links and files still count, because a trusted account can be broken into.
const SENDER_REASONS: ReasonId[] = [
  'brand-name',
  'org-free-mail',
  'lookalike',
  'foreign-letters',
  'risky-tld',
  'random-address',
  'known-name-new-address',
  'fake-reply',
  'brand-mention',
];

const POINTS: Partial<Record<ReasonId, number>> = {
  'brand-name': 45,
  'org-free-mail': 20,
  lookalike: 50,
  'foreign-letters': 60,
  'risky-tld': 12,
  'random-address': 12,
  'known-name-new-address': 40,
  'blocked-sender': 85,
  pressure: 10, // 20 when two kinds of pressure show up
  'brand-mention': 10,
  exclamations: 5,
  'fake-reply': 15,
  'double-extension': 45,
  'dangerous-file': 35,
  'macro-file': 25,
};

export function pointsFor(id: ReasonId): number {
  return POINTS[id] ?? 0;
}

export const SUSPICIOUS_FROM = 40;
export const DANGER_FROM = 70;

// Until we have seen this many addresses we cannot tell who is new, so those checks wait.
export const LEARNING_SENDERS = 50;

// Lower case, punctuation removed, padded with spaces so whole words can be matched.
function words(text: string): string {
  return (
    ' ' +
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}]+/gu, ' ')
      .trim() +
    ' '
  );
}

export function hasWords(text: string, phrase: string): boolean {
  return words(text).includes(words(phrase));
}

// "Cohen  Dana" and "dana cohen" become the same name.
// Titles are dropped, so "Dr. Dana Levi" is the same name as "Dana Levi". The quote in
// ד"ר and עו"ד splits them into single letters, which are dropped as initials.
const TITLES = ['dr', 'mr', 'mrs', 'ms', 'prof', 'עו', 'פרופ', 'מר', 'גב'];

export function normalizeName(name: string): string {
  return words(name)
    .trim()
    .split(' ')
    .filter((word) => [...word].length > 1 && !TITLES.includes(word))
    .sort()
    .join(' ');
}

function nameBrand(name: string): Brand | null {
  const whole = words(name).trim();
  for (const brand of BRANDS) {
    if (brand.aliases.some((alias) => hasWords(name, alias))) return brand;
    if (brand.strictAliases?.some((alias) => words(alias).trim() === whole)) return brand;
  }
  return null;
}

function mentionedBrand(text: string): Brand | null {
  return BRANDS.find((brand) => brand.aliases.some((alias) => hasWords(text, alias))) ?? null;
}

export function looksRandom(text: string): boolean {
  const s = text.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (s.length < 7) return false;
  if (/[bcdfghjklmnpqrstvwxz]{6,}/.test(s)) return true;

  const digits = s.replace(/\D/g, '').length;
  let switches = 0;
  for (let i = 1; i < s.length; i++) {
    if (/\d/.test(s[i]!) !== /\d/.test(s[i - 1]!)) switches++;
  }
  return digits / s.length >= 0.3 && switches >= 3;
}

export function pressureWords(text: string): string[] {
  const lower = text.toLowerCase();
  const found: string[] = [];
  for (const list of Object.values(PRESSURE_WORDS)) {
    const word = list.find((w) => lower.includes(w));
    if (word) found.push(word);
  }
  return found;
}

function extensions(fileName: string): [string, string] {
  const parts = fileName.toLowerCase().trim().split('.');
  const last = parts.length > 1 ? parts[parts.length - 1]! : '';
  const before = parts.length > 2 ? parts[parts.length - 2]! : '';
  return [before, last];
}

// Another address we know under the same name. Inside one company a second address is normal,
// but anyone can open a new free mail address with a contact's name.
function sameNameElsewhere(history: History, name: string, email: string): string | null {
  const domain = mainDomain(domainOf(email));
  const freeMail = FREE_MAIL.some((free) => isUnder(domainOf(email), free));
  for (const [address, record] of Object.entries(history.senders)) {
    if (record.name !== name || address === email) continue;
    if (history.links?.[email]?.includes(address)) continue;
    if (freeMail || mainDomain(domainOf(address)) !== domain) return address;
  }
  return null;
}

// A sender counts as known once we saw them in another conversation.
export function isKnown(history: History, email: string, threadId: string): boolean {
  if (history.trust?.[email] === 'trusted') return true;
  const record = history.senders[email];
  return record !== undefined && record.firstThread !== threadId;
}

export function scanRow(row: InboxRow, history: History): ScanResult {
  const email = row.senderEmail;
  const trust = history.trust?.[email];

  const reasons: Reason[] = [];
  const add = (id: ReasonId, detail?: string) => {
    if (reasons.some((r) => r.id === id)) return;
    if (trust === 'trusted' && SENDER_REASONS.includes(id)) return;
    reasons.push({ id, detail: detail?.slice(0, 200) });
  };
  if (trust === 'blocked') add('blocked-sender');

  const host = domainOf(email);
  const localPart = email.split('@')[0] ?? '';
  const known = isKnown(history, email, row.threadId);
  const learning = Object.keys(history.senders).length < LEARNING_SENDERS;
  const freeMail = FREE_MAIL.some((domain) => isUnder(host, domain));
  const text = `${row.subject} ${row.snippet}`;

  // Sender name against address
  const brand = nameBrand(row.senderName);
  if (brand && !brandOwns(brand, host)) {
    add('brand-name', brand.name);
  } else if (freeMail && ORG_WORDS.some((word) => hasWords(row.senderName, word))) {
    add('org-free-mail');
  }

  // Sender domain
  if (hasForeignLetters(host)) {
    add('foreign-letters', host);
  } else {
    const imitated = imitatedDomain(host);
    if (imitated) add('lookalike', imitated);
  }
  if (RISKY_TLDS.includes(topLevelDomain(host))) add('risky-tld', host);
  if (looksRandom(localPart) || looksRandom(mainDomain(host).split('.')[0] ?? '')) {
    add('random-address');
  }

  // Sender history
  if (!learning && !known) {
    const name = normalizeName(row.senderName);
    if (name.includes(' ') && name.replace(/ /g, '').length >= 5) {
      const other = sameNameElsewhere(history, name, email);
      if (other) add('known-name-new-address', other);
    }
    if (/^\s*(re|fwd?|fw|תשובה|השב|הועבר|העברה)\s*:/i.test(row.subject)) add('fake-reply');
  }

  // Subject and snippet
  const pressure = pressureWords(text);
  if (pressure.length > 0) add('pressure', pressure.slice(0, 3).join(', '));

  const mentioned = mentionedBrand(text);
  if (mentioned && !brand && !known && !brandOwns(mentioned, host)) {
    add('brand-mention', mentioned.name);
  }

  if (/!!/.test(row.subject) || (row.subject.match(/!/g) ?? []).length >= 3) add('exclamations');

  // Attached files
  for (const file of row.attachments) {
    const [before, last] = extensions(file);
    const hiddenType =
      DOCUMENT_EXTENSIONS.includes(before) && last && !DOCUMENT_EXTENSIONS.includes(last);
    // U+202E flips the text direction, so "exe.pdf" can be shown for a file ending in .exe
    if (file.includes('\u202e') || hiddenType) {
      add('double-extension', file);
    }
    if (DANGEROUS_EXTENSIONS.includes(last)) add('dangerous-file', file);
    if (MACRO_EXTENSIONS.includes(last)) add('macro-file', file);
  }

  let score = 0;
  for (const reason of reasons) {
    score += POINTS[reason.id] ?? 0;
  }
  if (pressure.length >= 2) score += 10;
  score = Math.min(score, 100);

  return { threadId: row.threadId, score, level: levelOf(score), reasons };
}

// In strict mode both thresholds are a little lower.
export function levelOf(score: number, sensitivity: Sensitivity = 'balanced'): Level {
  const shift = sensitivity === 'strict' ? 5 : 0;
  if (score >= DANGER_FROM - shift) return 'danger';
  if (score >= SUSPICIOUS_FROM - shift) return 'suspicious';
  return 'none';
}

export function rememberSender(
  history: History,
  row: Pick<InboxRow, 'threadId' | 'senderName' | 'senderEmail'>,
  now: number,
): void {
  if (!row.senderEmail || row.senderEmail in history.senders) return;
  history.senders[row.senderEmail] = {
    name: normalizeName(row.senderName),
    firstSeen: now,
    firstThread: row.threadId,
  };
}
