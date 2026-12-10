import type { Reason, ReasonId, ScanResult } from '../core/types.ts';

type Lang = 'he' | 'en';

const LABELS = {
  en: { suspicious: 'Suspicious', danger: 'Very suspicious', score: 'score' },
  he: { suspicious: 'חשוד', danger: 'חשוד מאוד', score: 'ציון' },
};

// {d} is replaced by the reason's detail.
const REASONS: Record<ReasonId, Record<Lang, string>> = {
  'brand-name': {
    en: 'The sender calls itself {d}, but the address is not from {d}.',
    he: 'השולח מציג את עצמו בשם {d}, אבל הכתובת לא שייכת ל-{d}.',
  },
  'org-free-mail': {
    en: 'An organisation name, sent from a free mail address.',
    he: 'שם של ארגון, אבל הכתובת היא של תיבת דואר חינמית.',
  },
  lookalike: {
    en: "The sender's domain imitates {d}.",
    he: 'הדומיין של השולח מחקה את {d}.',
  },
  'foreign-letters': {
    en: "The sender's domain uses letters from another alphabet ({d}).",
    he: 'בדומיין של השולח יש אותיות מאלפבית אחר ({d}).',
  },
  'risky-tld': {
    en: "The sender's domain has an ending that is common in phishing ({d}).",
    he: 'לדומיין של השולח יש סיומת שנפוצה בפישינג ({d}).',
  },
  'random-address': {
    en: 'The address looks randomly made up.',
    he: 'הכתובת נראית אקראית.',
  },
  'known-name-new-address': {
    en: 'The name matches someone who writes to you from {d}, but this address is new.',
    he: 'השם זהה לשולח שכותב לך מ-{d}, אבל הכתובת הזו חדשה.',
  },
  pressure: {
    en: 'Pressure wording: {d}.',
    he: 'ניסוח של לחץ: {d}.',
  },
  'brand-mention': {
    en: 'Mentions {d}, but the sender is not from {d}.',
    he: 'ההודעה מזכירה את {d}, אבל השולח לא שייך ל-{d}.',
  },
  exclamations: {
    en: 'Many exclamation marks in the subject.',
    he: 'הרבה סימני קריאה בנושא.',
  },
  'fake-reply': {
    en: 'Looks like a reply, but you have no earlier mail from this sender.',
    he: 'נראה כמו תשובה, אבל אין הודעות קודמות מהשולח הזה.',
  },
  'double-extension': {
    en: 'The attached file hides its real type ({d}).',
    he: 'הקובץ המצורף מסתיר את הסוג האמיתי שלו ({d}).',
  },
  'dangerous-file': {
    en: 'The attached file can run code on your computer ({d}).',
    he: 'הקובץ המצורף יכול להריץ קוד במחשב ({d}).',
  },
  'macro-file': {
    en: 'The attached document can contain macros ({d}).',
    he: 'המסמך המצורף יכול להכיל מאקרו ({d}).',
  },
};

const STYLE = `
  span {
    display: inline-block;
    margin-inline-end: 6px;
    padding: 0 6px;
    border-radius: 8px;
    font: 600 11px/18px Arial, sans-serif;
    color: #fff;
    cursor: help;
  }
  .suspicious { background: #e37400; }
  .danger { background: #c5221f; }
`;

export function pageLang(): Lang {
  return document.documentElement.lang.toLowerCase().startsWith('he') ? 'he' : 'en';
}

export function reasonText(reason: Reason, lang: Lang): string {
  // Direction marks in a file name could make the tooltip show something else.
  const detail = (reason.detail ?? '').replace(/[\u202a-\u202e\u2066-\u2069]/g, '');
  return REASONS[reason.id][lang].replaceAll('{d}', detail);
}

export function tooltip(result: ScanResult, lang: Lang): string {
  const level = result.level === 'danger' ? 'danger' : 'suspicious';
  const header = `Phisherman: ${LABELS[lang][level]} (${LABELS[lang].score} ${result.score})`;
  return [header, ...result.reasons.map((reason) => '• ' + reasonText(reason, lang))].join('\n');
}

// Adds the badge in front of the subject, or updates the one that is already there.
export function markRow(cell: Element, result: ScanResult, lang: Lang): void {
  if (result.level === 'none') return;

  let host = cell.querySelector(':scope > [data-phisherman]');
  if (host?.getAttribute('data-phisherman') === `${result.level}:${result.score}`) return;
  host?.remove();

  host = document.createElement('span');
  host.setAttribute('data-phisherman', `${result.level}:${result.score}`);
  const shadow = host.attachShadow({ mode: 'closed' });

  const style = document.createElement('style');
  style.textContent = STYLE;
  const badge = document.createElement('span');
  badge.className = result.level;
  badge.textContent = LABELS[lang][result.level];
  badge.title = tooltip(result, lang);

  shadow.append(style, badge);
  cell.prepend(host);
}
