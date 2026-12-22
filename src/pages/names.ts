// Short names for the dashboard: findings, tactics, removed details and analysis statuses.

import type { Lang } from './text.ts';

type Names = Record<string, Record<Lang, string>>;

export const SIGNALS: Names = {
  'brand-name': { en: 'Brand name in the sender', he: 'שם של מותג בשם השולח' },
  'org-free-mail': { en: 'Organisation on free mail', he: 'ארגון מכתובת חינמית' },
  lookalike: { en: 'Imitated domain', he: 'דומיין מחקה' },
  'foreign-letters': { en: 'Letters from another alphabet', he: 'אותיות מאלפבית אחר' },
  'risky-tld': { en: 'Risky domain ending', he: 'סיומת דומיין מסוכנת' },
  'random-address': { en: 'Random-looking address', he: 'כתובת שנראית אקראית' },
  'known-name-new-address': { en: 'Known name, new address', he: 'שם מוכר, כתובת חדשה' },
  'blocked-sender': { en: 'Blocked sender', he: 'שולח חסום' },
  pressure: { en: 'Pressure wording', he: 'ניסוח של לחץ' },
  'brand-mention': { en: 'Brand mentioned by an outsider', he: 'אזכור מותג משולח זר' },
  exclamations: { en: 'Many exclamation marks', he: 'הרבה סימני קריאה' },
  'fake-reply': { en: 'Fake reply', he: 'תשובה מזויפת' },
  'double-extension': { en: 'Hidden file type', he: 'סוג קובץ מוסתר' },
  'dangerous-file': { en: 'Program as attachment', he: 'תוכנה כקובץ מצורף' },
  'macro-file': { en: 'Document with macros', he: 'מסמך עם מאקרו' },
  'link-mismatch': { en: 'Link leads elsewhere', he: 'קישור מוביל למקום אחר' },
  'link-lookalike': { en: 'Link to an imitated domain', he: 'קישור לדומיין מחקה' },
  'link-ip': { en: 'Link to a bare IP address', he: 'קישור לכתובת IP' },
  'link-userinfo': { en: 'Link with a misleading start', he: 'קישור עם התחלה מטעה' },
  'link-risky-tld': { en: 'Link with a risky ending', he: 'קישור עם סיומת מסוכנת' },
  'new-domain': { en: 'Newly registered domain', he: 'דומיין שנרשם לאחרונה' },
  'hidden-text': { en: 'Hidden text', he: 'טקסט מוסתר' },
  'hidden-instructions': { en: 'Hidden instructions', he: 'הוראות מוסתרות' },
  'provider-warning': { en: 'Mail provider warning', he: 'אזהרה של ספק הדואר' },
  'unverified-sender': { en: 'Unverified sender', he: 'שולח לא מאומת' },
  'sent-via': { en: 'Sent through another domain', he: 'נשלח דרך דומיין אחר' },
};

export const TACTICS: Names = {
  urgency_pressure: { en: 'Urgency', he: 'דחיפות' },
  threat_or_fear: { en: 'Threats and fear', he: 'איומים והפחדה' },
  credential_request: { en: 'Asks for a password', he: 'בקשת סיסמה' },
  payment_or_transfer_request: { en: 'Asks for payment', he: 'בקשת תשלום' },
  authority_impersonation: { en: 'Poses as an authority', he: 'התחזות לגורם סמכותי' },
  brand_impersonation: { en: 'Poses as a company', he: 'התחזות לחברה' },
  reward_or_prize: { en: 'Prize or reward', he: 'פרס או הטבה' },
  secrecy_request: { en: 'Asks for secrecy', he: 'בקשה לשמור בסוד' },
  link_pressure: { en: 'Pushes to click a link', he: 'לחץ ללחוץ על קישור' },
  attachment_lure: { en: 'Pushes to open a file', he: 'לחץ לפתוח קובץ' },
  sender_content_mismatch: { en: 'Sender does not fit the content', he: 'השולח לא מתאים לתוכן' },
  unusual_request: { en: 'Unusual request', he: 'בקשה חריגה' },
};

export const REMOVED: Names = {
  EMAIL: { en: 'Email addresses', he: 'כתובות מייל' },
  PHONE: { en: 'Phone numbers', he: 'מספרי טלפון' },
  ID_NUMBER: { en: 'ID numbers', he: 'מספרי זהות' },
  CARD: { en: 'Card numbers', he: 'מספרי כרטיס' },
  BANK_ACCOUNT: { en: 'Bank accounts', he: 'חשבונות בנק' },
  CODE: { en: 'Codes', he: 'קודים' },
  DATE_OF_BIRTH: { en: 'Dates of birth', he: 'תאריכי לידה' },
  ADDRESS: { en: 'Street addresses', he: 'כתובות מגורים' },
  RECIPIENT_NAME: { en: 'Your name', he: 'השם שלך' },
  NUMBER: { en: 'Other long numbers', he: 'מספרים ארוכים אחרים' },
};

export const STATUSES: Names = {
  used: { en: 'Sent to Gemini', he: 'נשלח ל-Gemini' },
  cached: { en: 'Answered from the saved answers', he: 'נענה מתשובה שמורה' },
  skipped_known_clean: { en: 'Not sent: known sender', he: 'לא נשלח: שולח מוכר' },
  skipped_local_only: { en: 'Not sent: local checks only', he: 'לא נשלח: בדיקות מקומיות בלבד' },
  skipped_no_consent: { en: 'Not sent: not turned on', he: 'לא נשלח: לא הופעל' },
  skipped_budget: { en: 'Not sent: daily limit', he: 'לא נשלח: מגבלה יומית' },
  skipped_empty: { en: 'Not sent: too little text', he: 'לא נשלח: מעט מדי טקסט' },
  failed_guard: { en: 'Not sent: could not be cleaned', he: 'לא נשלח: לא נוקה מספיק' },
  failed_network: { en: 'Failed: no answer', he: 'נכשל: אין תשובה' },
  failed_quota: { en: 'Failed: service busy', he: 'נכשל: השירות עמוס' },
  failed_auth: { en: 'Failed: key problem', he: 'נכשל: בעיה במפתח' },
  failed_blocked: { en: 'Failed: refused', he: 'נכשל: סירוב' },
  failed_invalid: { en: 'Failed: bad answer', he: 'נכשל: תשובה לא תקינה' },
};

export function nameOf(names: Names, key: string, lang: Lang): string {
  return names[key]?.[lang] ?? key;
}
