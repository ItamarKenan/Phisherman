import type { Reason, ReasonId, ScanResult } from '../core/types.ts';

export type Lang = 'he' | 'en';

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
  'blocked-sender': {
    en: 'You blocked this sender.',
    he: 'חסמת את השולח הזה.',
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
  'link-mismatch': {
    en: 'A link shows one address but leads to another ({d}).',
    he: 'קישור מציג כתובת אחת אבל מוביל לכתובת אחרת ({d}).',
  },
  'link-lookalike': {
    en: 'A link leads to a domain that imitates a known one ({d}).',
    he: 'קישור מוביל לדומיין שמחקה דומיין מוכר ({d}).',
  },
  'link-ip': {
    en: 'A link leads to a bare IP address ({d}).',
    he: 'קישור מוביל לכתובת IP במקום לשם אתר ({d}).',
  },
  'link-userinfo': {
    en: 'A link hides its real destination after an @ sign ({d}).',
    he: 'קישור מסתיר את היעד האמיתי שלו אחרי הסימן @ ({d}).',
  },
  'link-risky-tld': {
    en: 'A link leads to a domain ending that is common in phishing ({d}).',
    he: 'קישור מוביל לדומיין עם סיומת שנפוצה בפישינג ({d}).',
  },
  'new-domain': {
    en: 'A domain in this message was registered only days ago: {d}.',
    he: 'דומיין בהודעה נרשם לפני ימים ספורים: {d}.',
  },
  'hidden-text': {
    en: 'The message hides text that asks for details or payment.',
    he: 'בהודעה יש טקסט מוסתר שמבקש פרטים או תשלום.',
  },
  'hidden-instructions': {
    en: 'The message hides text that tries to give instructions to an automatic checker.',
    he: 'בהודעה יש טקסט מוסתר שמנסה לתת הוראות לכלי בדיקה אוטומטי.',
  },
  'provider-warning': {
    en: 'Gmail itself warns about this message.',
    he: 'Gmail עצמו מזהיר מפני ההודעה הזו.',
  },
  'unverified-sender': {
    en: 'Gmail could not verify who sent this message.',
    he: 'Gmail לא הצליח לאמת מי שלח את ההודעה.',
  },
  'sent-via': {
    en: 'The message was sent through another domain ({d}).',
    he: 'ההודעה נשלחה דרך דומיין אחר ({d}).',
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

// The reason's text split around its detail: [text, detail, text, ...], so the panel can
// show the detail (often a domain) in its own direction.
export function reasonParts(reason: Reason, lang: Lang): string[] {
  // Direction marks in a file name could make the text show something else.
  const detail = (reason.detail ?? '').replace(/[\u202a-\u202e\u2066-\u2069]/g, '');
  const parts: string[] = [];
  REASONS[reason.id][lang].split('{d}').forEach((text, i) => {
    if (i > 0) parts.push(detail);
    parts.push(text);
  });
  return parts;
}

export function reasonText(reason: Reason, lang: Lang): string {
  return reasonParts(reason, lang).join('');
}

export function tooltip(result: ScanResult, lang: Lang): string {
  const level = result.level === 'danger' ? 'danger' : 'suspicious';
  const header = `Phisherman: ${LABELS[lang][level]} (${LABELS[lang].score} ${result.score})`;
  return [header, ...result.reasons.map((reason) => '• ' + reasonText(reason, lang))].join('\n');
}

// Adds the badge in front of the subject, or updates the one that is already there.
export function markRow(cell: Element, result: ScanResult, lang: Lang): void {
  let host = cell.querySelector(':scope > [data-phisherman]');
  if (host?.getAttribute('data-phisherman') === `${result.level}:${result.score}`) return;
  host?.remove();
  // The full check of an opened message can clear a badge the list scan put there.
  if (result.level === 'none') return;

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
