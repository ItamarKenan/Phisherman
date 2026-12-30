// Removes personal details from text before any of it is sent to the language model.
// Each detail is replaced by a tag that keeps its type ("[PHONE]") and drops its value.
// Only the number of tags of each type is kept, never the values.

import { mainDomain } from './domains.ts';
import { PRESSURE_WORDS } from './lists.ts';

// Text that went through redact(). The model request is built only from this type.
export type RedactedText = string & { readonly redacted: true };

export interface User {
  name: string;
  email: string;
}

export type Counts = Record<string, number>;

// Splits on tags we already put in, so later steps never touch them.
const TAG = /(\[[A-Z_0-9]+(?::[^\]\s]*)?\])/;

// Not preceded by a letter, so "valid" does not count as "id". Hebrew prefixes like ב are fine.
const KW_START = '(?<![A-Za-z])';
const KW_END = '(?![\\p{L}])';

function keywords(words: string[]): string {
  return KW_START + '(?:' + words.join('|') + ')' + KW_END;
}

const ID_WORDS = keywords([
  'ת\\.ז',
  'ת"ז',
  'תעודת זהות',
  'מספר זהות',
  'ID',
  'ID number',
  'passport',
  'דרכון',
]);
const BANK_WORDS = keywords([
  'חשבון',
  "מס' חשבון",
  'מספר חשבון',
  'סניף',
  'account',
  'account number',
  'acct',
  'branch',
]);
const CODE_WORDS = keywords([
  'קוד',
  'קוד אימות',
  'מספר האימות',
  'סיסמה',
  'סיסמא',
  'סיסמת',
  'OTP',
  'PIN',
  'code',
  'password',
  'passcode',
  'verification',
  'token',
]);
const BIRTH_WORDS = keywords([
  'תאריך לידה',
  'תאריך הלידה',
  'ת\\. לידה',
  'נולד',
  'נולדה',
  'נולדת',
  'date of birth',
  'birth date',
  'DOB',
  'D\\.O\\.B',
  'born',
]);
// 03.11.1975, "2 במרץ 1985", "March 3, 1986"
const DATE =
  '\\d{1,2}[./-]\\d{1,2}[./-]\\d{2,4}|\\d{1,2}\\s+ב?\\p{L}+\\s+\\d{4}|\\p{L}+\\s+\\d{1,2},?\\s+\\d{4}';

const GENERIC_NAMES = [
  'לקוח',
  'לקוחה',
  'לקוחות',
  'לכולם',
  'יקר',
  'יקרה',
  'רב',
  'customer',
  'client',
  'user',
  'sir',
  'madam',
  'or',
  'valued',
  'team',
  'all',
  'there',
  'everyone',
];

const GREETINGS = [
  'שלום',
  'היי',
  'הי',
  'לכבוד',
  'בוקר טוב',
  'ערב טוב',
  'dear',
  'hello',
  'hi',
  'hey',
  'good morning',
  'good afternoon',
  'good evening',
];
const TITLES = '(?:mr|mrs|ms|miss|dr|prof)\\.?\\s+';

const STOP_WORDS = ['the', 'and', 'of', 'van', 'von', 'de', 'בן', 'בת'];

function replaceOutsideTags(
  text: string,
  pattern: RegExp,
  replace: (match: string, ...groups: string[]) => string,
): string {
  return text
    .split(TAG)
    .map((part, i) => (i % 2 === 1 ? part : part.replace(pattern, replace)))
    .join('');
}

function digitsOf(text: string): string {
  return text.replace(/\D/g, '');
}

function luhn(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  return sum % 10 === 0;
}

export function validIsraeliId(id: string): boolean {
  const digits = id.padStart(9, '0');
  if (digits.length !== 9) return false;
  let sum = 0;
  for (let i = 0; i < 9; i++) {
    let d = Number(digits[i]) * (i % 2 === 0 ? 1 : 2);
    if (d > 9) d -= 9;
    sum += d;
  }
  return sum % 10 === 0;
}

function validIban(text: string): boolean {
  const iban = text.replace(/[ -]/g, '');
  const moved = iban.slice(4) + iban.slice(0, 4);
  let rest = 0;
  for (const char of moved) {
    const value = /[A-Z]/.test(char) ? String(char.charCodeAt(0) - 55) : char;
    for (const digit of value) rest = (rest * 10 + Number(digit)) % 97;
  }
  return rest === 1;
}

function normalize(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff\u00ad]/g, '');
}

function escape(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// The user's own name and address, as they appear in mail sent to them.
function userPatterns(user: User): RegExp[] {
  const parts = user.name
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.includes(w.toLowerCase()));
  const local = user.email.split('@')[0] ?? '';
  const words = [user.name.trim(), ...parts];
  if (local.length >= 4) words.push(local);
  return words
    .filter((w) => w !== '')
    .sort((a, b) => b.length - a.length)
    .map((w) => {
      // A Hebrew name can carry a one-letter prefix: "לדנה", "ודנה".
      const before = /[\u05d0-\u05ea]/.test(w)
        ? '(?<=(?:^|[^\\p{L}\\p{N}])[ובכלמשה]?)'
        : '(?<![\\p{L}\\p{N}])';
      return new RegExp(`${before}${escape(w)}(?![\\p{L}\\p{N}])`, 'giu');
    });
}

export function redact(input: string, user: User, counts: Counts = {}): RedactedText {
  let text = normalize(input);

  const tag = (name: string, pattern: RegExp, valid?: (match: string) => boolean) => {
    text = replaceOutsideTags(text, pattern, (match) => {
      if (valid && !valid(match)) return match;
      counts[name] = (counts[name] ?? 0) + 1;
      return `[${name}]`;
    });
  };

  // A keyword followed by a value: only the value is replaced.
  const afterKeyword = (name: string, pattern: RegExp) => {
    text = replaceOutsideTags(text, pattern, (_match, before = '', value = '') => {
      counts[name] = (counts[name] ?? 0) + 1;
      // "password: abc123." should keep its full stop.
      return before + `[${name}]` + (value.endsWith('.') ? '.' : '');
    });
  };

  text = replaceOutsideTags(text, /\b(?:https?:\/\/|www\.)[^\s<>"')\]]+/giu, (url) => {
    counts.URL = (counts.URL ?? 0) + 1;
    try {
      const host = new URL(url.startsWith('www.') ? 'https://' + url : url).hostname;
      return `[URL:${mainDomain(host)}]`;
    } catch {
      return '[URL]';
    }
  });

  tag('EMAIL', /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g);
  tag(
    'BANK_ACCOUNT',
    /\b[A-Z]{2}\d{2}(?:[ -]?[A-Z0-9]{4}){2,7}(?:[ -]?[A-Z0-9]{1,4})?\b/g,
    validIban,
  );
  tag('CARD', /(?<!\d)(?:\d[ -]?){12,18}\d(?!\d)/g, (m) => luhn(digitsOf(m)));
  afterKeyword(
    'CARD_LAST4',
    /((?:ending (?:in|with)|ends (?:in|with)|last (?:4|four) digits|המסתיי(?:ם|מת) ב|ספרות(?:יו)? (?:ה)?אחרונות)\D{0,25})(\d{4})(?!\d)/giu,
  );
  // A card shown masked: "****4007", "•••• 2017".
  tag('CARD_LAST4', /(?:[*•xX]\s?){3,}\d{4}(?!\d)/g);
  tag('PHONE', /(?<![\d+])(?:\+?972[\s.-]?|0)(?:5\d|7\d|[23489])[\s.-]?\d{3}[\s.-]?\d{4}(?!\d)/g);
  tag('PHONE', /(?<![\d+])\+\d{1,3}[\s-]?(?:\(?\d{1,4}\)?[\s-]?){2,4}\d{2,4}(?!\d)/g);
  tag('ID_NUMBER', /(?<!\d)\d{9}(?!\d)/g, validIsraeliId);
  afterKeyword('ID_NUMBER', new RegExp(`(${ID_WORDS}[^\\d\\n]{0,20}?)(\\d{5,9})(?!\\d)`, 'giu'));
  afterKeyword(
    'BANK_ACCOUNT',
    new RegExp(`(${BANK_WORDS}[^\\d\\n]{0,25}?)(\\d[\\d/-]{1,13}\\d)(?![\\d/-])`, 'giu'),
  );
  afterKeyword('CODE', new RegExp(`(${CODE_WORDS}[^\\d\\n:]{0,30}?:\\s*)(\\S+)`, 'giu'));
  afterKeyword('CODE', new RegExp(`(${CODE_WORDS}[^\\d\\n]{0,30}?)(\\d{4,8})(?!\\d)`, 'giu'));
  // "your new password is Ln5$wq2Z", "log in with password Tr8!mz4Q"
  afterKeyword(
    'CODE',
    new RegExp(`(${CODE_WORDS}[^\\d\\n:]{0,20}?\\s(?:is|היא|הוא)\\s+)(\\S+)`, 'giu'),
  );
  afterKeyword('CODE', new RegExp(`(${CODE_WORDS}\\s+)((?=\\S*\\d)\\S{6,})`, 'giu'));
  // The code first: "400685 is your login code".
  text = replaceOutsideTags(
    text,
    new RegExp(`(?<!\\d)\\d{5,8}(?!\\d)(?=[^\\d]{0,30}?${CODE_WORDS})`, 'giu'),
    () => {
      counts.CODE = (counts.CODE ?? 0) + 1;
      return '[CODE]';
    },
  );
  afterKeyword('DATE_OF_BIRTH', new RegExp(`(${BIRTH_WORDS}[^\\d\\n]{0,20}?)(${DATE})`, 'giu'));

  tag(
    'ADDRESS',
    /(?:רחוב|רח'|שדרות|שד'|דרך|סמטת|כיכר)\s+[\u05d0-\u05ea"' -]{2,30}?\s*\d{1,4}(?!\d)(?:\s*,\s*[\u05d0-\u05ea]+(?:[ -][\u05d0-\u05ea]+)?)?/g,
  );
  tag(
    'ADDRESS',
    /\b\d{1,5}\s+(?:[A-Z][a-z]+\s){1,3}(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Lane|Ln|Drive|Dr)\b\.?/g,
  );

  for (const pattern of userPatterns(user)) tag('RECIPIENT_NAME', pattern);

  const isGeneric = (name: string) =>
    name
      .toLowerCase()
      .split(/\s+/)
      .every((w) => GENERIC_NAMES.includes(w) || GREETINGS.includes(w));
  const greetName = (before: string, name: string, after: string) => {
    if (isGeneric(name)) return before + name + after;
    counts.NAME = (counts.NAME ?? 0) + 1;
    return before + '[NAME]' + after;
  };
  text = replaceOutsideTags(
    text,
    new RegExp(
      `((?<![\\p{L}])(?:${GREETINGS.join('|')})\\s+(?:${TITLES})?)([\\p{L}'-]+(?:\\s[\\p{L}'-]+){0,2})(\\s*(?:[,:!.\\n]|$))`,
      'giu',
    ),
    (_m, before = '', name = '', after = '') => greetName(before, name, after),
  );
  text = replaceOutsideTags(
    text,
    /((?:^|\n)\s*)([\u05d0-\u05ea'-]+(?:\s[\u05d0-\u05ea'-]+)?)(\s+יקר(?:ה)?\s*[,:!.\n])/gu,
    (_m, before = '', name = '', after = '') => greetName(before, name, after),
  );

  tag('NUMBER', /(?<!\d)\d(?:[\s-]?\d){6,}(?!\d)/g);
  // A dot after every digit is a way to hide a number. Dates have two digits or more between dots.
  tag('NUMBER', /(?<![\d.])\d(?:\.\d){6,}(?![\d.])/g);

  return text as RedactedText;
}

// Long bodies keep the start, the end, and short pieces around links and requests,
// so padding a message with harmless text does not hide what it asks for.
const HEAD = 1000;
const TAIL = 400;
const WINDOW = 150;
const WINDOWS_TOTAL = 600;
const MAX_LENGTH = 2000;
const GAP = '\n[…]\n';

// Moves a cut to the nearest space before it, so words and tags stay whole.
function atSpace(text: string, pos: number): number {
  if (pos <= 0) return 0;
  if (pos >= text.length) return text.length;
  const space = text.lastIndexOf(' ', pos);
  const newline = text.lastIndexOf('\n', pos);
  const cut = Math.max(space, newline);
  return cut > 0 ? cut : pos;
}

export function truncate(input: RedactedText): RedactedText {
  const text: string = input;
  if (text.length <= MAX_LENGTH) return input;

  const headEnd = atSpace(text, HEAD);
  const tailStart = atSpace(text, text.length - TAIL);

  const requestWords = [...PRESSURE_WORDS.credentials!, ...PRESSURE_WORDS.payment!];
  const lower = text.toLowerCase();
  const spots: number[] = [];
  for (const match of text.matchAll(/\[URL[:\]]/g)) spots.push(match.index);
  for (const word of requestWords) {
    let at = lower.indexOf(word, headEnd);
    while (at !== -1 && at < tailStart) {
      spots.push(at);
      at = lower.indexOf(word, at + word.length);
    }
  }
  spots.sort((a, b) => a - b);

  const windows: [number, number][] = [];
  let used = 0;
  for (const spot of spots) {
    if (spot < headEnd || spot >= tailStart) continue;
    const start = Math.max(atSpace(text, spot - WINDOW), headEnd);
    const end = Math.min(atSpace(text, spot + WINDOW), tailStart);
    const last = windows[windows.length - 1];
    if (last && start <= last[1]) {
      used += end - last[1];
      last[1] = Math.max(last[1], end);
    } else {
      used += end - start;
      windows.push([start, end]);
    }
    if (used >= WINDOWS_TOTAL) break;
  }

  const parts = [text.slice(0, headEnd)];
  for (const [start, end] of windows) parts.push(text.slice(start, end).trim());
  parts.push(text.slice(tailStart).trim());
  return parts.filter((p) => p !== '').join(GAP) as RedactedText;
}

// A last check on the finished request, independent of the steps above.
// Returns what kind of problem was found, never the text itself.
export function checkPayload(payload: string, user: User): string | null {
  if (/\d{7,}/.test(payload)) return 'long-number';
  if (/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/.test(payload)) return 'email';
  if (/https?:\/\//i.test(payload) || /\?[^\s=&]+=[^\s&]/.test(payload)) return 'url';
  if (/[\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/.test(payload))
    return 'hidden-characters';
  if (userPatterns(user).some((pattern) => pattern.test(payload))) return 'user-name';
  if (new TextEncoder().encode(payload).length > 8 * 1024) return 'too-long';
  return null;
}
