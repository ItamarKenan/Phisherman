// Text of the welcome and options pages, in Hebrew and English.

export type Lang = 'he' | 'en';

const TEXT = {
  en: {
    title: 'Phisherman',
    intro:
      'Phisherman checks your Gmail and Outlook inbox for phishing. Suspicious messages get a badge in the list, and an opened message is checked in more detail.',
    consentTitle:
      'To analyse the wording of a message, Phisherman sends part of it to Google’s Gemini service.',
    consentClean:
      'Before anything is sent, Phisherman removes personal details on your computer and replaces them with labels: ID numbers, phone numbers, card and bank numbers, email addresses, verification codes, your name, street addresses, and any other long number.',
    sentTitle: 'Sent, after cleaning:',
    sentBody:
      'the subject; up to about 2,000 characters of the message text; the name and the domain the sender used; the domains of links; the types of attached files.',
    notSentTitle: 'Never sent:',
    notSentBody:
      'email addresses, attachments, images, earlier messages in the conversation, messages you have not opened, and messages from people you already correspond with when nothing looks wrong.',
    knowTitle: 'You should know:',
    knowBody:
      'this project uses Google’s free service tier. Google may keep what is sent, use it to improve its products, and have it read by human reviewers. Cleaning cannot catch everything, for example another person’s name written in the text.',
    localOnly:
      'Phisherman stores its results only on this computer, and never stores the text of your messages.',
    useGemini: 'Turn on wording analysis',
    useLocal: 'Use local checks only',
    done: 'Done. You can change this at any time in the options page.',
    openGmail: 'Open Gmail',
    openOutlook: 'Open Outlook',
    protection: 'Protection',
    enabled: 'Protection is on',
    gmail: 'Gmail',
    outlook: 'Outlook',
    wording: 'Wording analysis',
    statusGemini: 'On: cleaned parts of opened messages are sent to Gemini.',
    statusLocal: 'Off: only local checks are used.',
    statusNone: 'Not chosen yet: only local checks are used.',
    withdraw: 'Turn off wording analysis',
    readConsent: 'What is sent, and changing your choice',
    sensitivity: 'Sensitivity',
    balanced: 'Balanced',
    strict: 'Strict (more warnings)',
    data: 'Data',
    deleteData: 'Delete saved data',
    deleteConfirm:
      'Delete the list of known senders, the saved domain checks and the saved model answers?',
    deleted: 'Deleted.',
    version: 'Version',
  },
  he: {
    title: 'Phisherman',
    intro:
      'Phisherman בודק את תיבת הדואר שלך ב-Gmail וב-Outlook ומחפש פישינג. הודעות חשודות מקבלות סימון ברשימה, והודעה שפותחים נבדקת לעומק.',
    consentTitle: 'כדי לנתח את הניסוח של הודעה, Phisherman שולח חלק ממנה לשירות Gemini של Google.',
    consentClean:
      'לפני שמשהו נשלח, Phisherman מסיר במחשב שלך פרטים אישיים ומחליף אותם בתוויות: מספרי זהות, מספרי טלפון, מספרי כרטיס ובנק, כתובות מייל, קודי אימות, השם שלך, כתובות מגורים וכל מספר ארוך אחר.',
    sentTitle: 'נשלח, אחרי הניקוי:',
    sentBody:
      'הנושא; עד כ-2,000 תווים מטקסט ההודעה; השם והדומיין שהשולח השתמש בהם; הדומיינים של הקישורים; סוגי הקבצים המצורפים.',
    notSentTitle: 'לא נשלח אף פעם:',
    notSentBody:
      'כתובות מייל, קבצים מצורפים, תמונות, הודעות קודמות בשיחה, הודעות שלא פתחת, והודעות מאנשים שכבר התכתבת איתם כשאין בהן שום דבר חשוד.',
    knowTitle: 'חשוב לדעת:',
    knowBody:
      'הפרויקט משתמש בשירות החינמי של Google, ו-Google עשויה לשמור את מה שנשלח, להשתמש בו לשיפור המוצרים שלה ולתת לבודקים אנושיים לקרוא אותו. הניקוי לא תופס הכול, למשל שם של אדם אחר שכתוב בטקסט.',
    localOnly: 'Phisherman שומר את התוצאות רק במחשב הזה, ואף פעם לא שומר את הטקסט של ההודעות שלך.',
    useGemini: 'הפעלת ניתוח הניסוח',
    useLocal: 'רק בדיקות מקומיות',
    done: 'נשמר. אפשר לשנות את הבחירה בכל זמן בדף ההגדרות.',
    openGmail: 'פתיחת Gmail',
    openOutlook: 'פתיחת Outlook',
    protection: 'הגנה',
    enabled: 'ההגנה פעילה',
    gmail: 'Gmail',
    outlook: 'Outlook',
    wording: 'ניתוח ניסוח',
    statusGemini: 'פעיל: חלקים מנוקים מהודעות שנפתחו נשלחים ל-Gemini.',
    statusLocal: 'כבוי: רק בדיקות מקומיות.',
    statusNone: 'עוד לא נבחר: רק בדיקות מקומיות.',
    withdraw: 'כיבוי ניתוח הניסוח',
    readConsent: 'מה נשלח, ושינוי הבחירה',
    sensitivity: 'רגישות',
    balanced: 'מאוזנת',
    strict: 'מחמירה (יותר אזהרות)',
    data: 'נתונים',
    deleteData: 'מחיקת הנתונים השמורים',
    deleteConfirm:
      'למחוק את רשימת השולחים המוכרים, את בדיקות הדומיינים ואת התשובות השמורות של המודל?',
    deleted: 'נמחק.',
    version: 'גרסה',
  },
};

export type TextKey = keyof (typeof TEXT)['en'];

export const lang: Lang = chrome.i18n.getUILanguage().startsWith('he') ? 'he' : 'en';

export function text(key: TextKey): string {
  return TEXT[lang][key];
}

// Fills every element that has a data-text attribute, and sets the page direction.
export function fillPage(): void {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr';
  for (const element of document.querySelectorAll<HTMLElement>('[data-text]')) {
    element.textContent = text(element.dataset.text as TextKey);
  }
}
