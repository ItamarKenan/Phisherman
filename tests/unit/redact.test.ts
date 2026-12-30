import { describe, expect, it } from 'vitest';
import {
  checkPayload,
  redact,
  truncate,
  validIsraeliId,
  type Counts,
  type RedactedText,
} from '../../src/core/redact.ts';

const user = { name: 'Itamar Kenan', email: 'itamar.k@example.com' };
const clean = (text: string) => redact(text, user) as string;

describe('redact', () => {
  it('keeps only the domain of a link', () => {
    expect(clean('Log in at https://secure.leumi-login.co/a?b=1 now')).toBe(
      'Log in at [URL:leumi-login.co] now',
    );
    expect(clean('see www.paypal.com/help')).toBe('see [URL:paypal.com]');
  });

  it('removes email addresses', () => {
    expect(clean('write to dana.levi@corp.co.il today')).toBe('write to [EMAIL] today');
  });

  it('removes card numbers only when the checksum is right', () => {
    expect(clean('card 4580 1234 5678 9015 was charged')).toBe('card [CARD] was charged');
    expect(clean('order 4580 1234 5678 9011')).toBe('order [NUMBER]');
    expect(clean('the card ending in 1234 was used')).toBe(
      'the card ending in [CARD_LAST4] was used',
    );
  });

  it('removes Israeli and international phone numbers', () => {
    expect(clean('call 050-123-4567 or 03-1234567')).toBe('call [PHONE] or [PHONE]');
    expect(clean('call +972 52 123 4567')).toBe('call [PHONE]');
    expect(clean('call +1 (415) 555 0100')).toBe('call [PHONE]');
  });

  it('removes Israeli ID numbers with a valid check digit or a keyword', () => {
    expect(validIsraeliId('000000018')).toBe(true);
    expect(validIsraeliId('123456789')).toBe(false);
    expect(clean('my number is 000000018')).toBe('my number is [ID_NUMBER]');
    expect(clean('ת.ז: 12345')).toBe('ת.ז: [ID_NUMBER]');
    expect(clean('valid 12345 items')).toBe('valid 12345 items');
  });

  it('removes bank accounts', () => {
    expect(clean('IBAN IL62 0108 0000 0009 9999 999 here')).toBe('IBAN [BANK_ACCOUNT] here');
    expect(clean('מספר חשבון 12-345/678')).toBe('מספר חשבון [BANK_ACCOUNT]');
    expect(clean('חשבונית 12345')).toBe('חשבונית 12345');
  });

  it('removes codes and passwords', () => {
    expect(clean('Your verification code is 482913')).toBe('Your verification code is [CODE]');
    expect(clean('קוד אימות: 4821')).toBe('קוד אימות: [CODE]');
    expect(clean('password: hunter2.')).toBe('password: [CODE].');
  });

  it('removes dates of birth and addresses', () => {
    expect(clean('תאריך לידה 01/02/1999')).toBe('תאריך לידה [DATE_OF_BIRTH]');
    expect(clean('נא להגיע לרחוב הרצל 12, תל אביב מחר')).toBe('נא להגיע ל[ADDRESS] מחר');
    expect(clean('ship to 221 Baker Street today')).toBe('ship to [ADDRESS] today');
  });

  it("removes the user's own name and the name after a greeting", () => {
    expect(clean('Hi Itamar, your account Kenan')).toBe(
      'Hi [RECIPIENT_NAME], your account [RECIPIENT_NAME]',
    );
    expect(clean('Dear Dana Cohen,\nplease pay')).toBe('Dear [NAME],\nplease pay');
    expect(clean('שלום משה,')).toBe('שלום [NAME],');
    expect(clean('דנה יקרה,\nמצורף')).toBe('[NAME] יקרה,\nמצורף');
  });

  it('keeps generic greetings, which the model should see', () => {
    expect(clean('Dear customer,')).toBe('Dear customer,');
    expect(clean('שלום לקוח יקר,')).toBe('שלום לקוח יקר,');
  });

  it('removes any other long number', () => {
    expect(clean('tracking 1234 5678 90')).toBe('tracking [NUMBER]');
    expect(clean('only 123456 here')).toBe('only 123456 here');
  });

  it('removes codes, card endings and birth dates in other wordings', () => {
    expect(clean('400685 is your login code.')).toBe('[CODE] is your login code.');
    expect(clean('Your new password is Ln5$wq2Z')).toBe('Your new password is [CODE]');
    expect(clean('סיסמת הוויפי: Zy7*np4L')).toBe('סיסמת הוויפי: [CODE]');
    expect(clean('Visa ending with 6116.')).toBe('Visa ending with [CARD_LAST4].');
    expect(clean('כרטיס ****4007')).toBe('כרטיס [CARD_LAST4]');
    expect(clean('date of birth (March 3, 1986)')).toBe('date of birth ([DATE_OF_BIRTH])');
    expect(clean('In 2026 we moved.')).toBe('In 2026 we moved.');
  });

  it('finds names after more greetings and with a Hebrew prefix', () => {
    expect(clean('Dear Mr. Thompson, hello')).toBe('Dear Mr. [NAME], hello');
    expect(clean('בוקר טוב שירה, החבילה בדרך')).toBe('בוקר טוב [NAME], החבילה בדרך');
    expect(redact('שלחנו לדנה את הקבלה', { name: 'דנה לוי', email: 'x@y.com' })).toBe(
      'שלחנו ל[RECIPIENT_NAME] את הקבלה',
    );
    expect(clean('Dear valued customer, hi')).toBe('Dear valued customer, hi');
  });

  it('removes numbers written with dots, but keeps dates', () => {
    expect(clean('נייד: 054.664.5173')).toBe('נייד: [PHONE]');
    expect(clean('mobile 0.5.5.9.1.7.9.9.4.0')).toBe('mobile [NUMBER]');
    expect(clean('עד 12.03.2026 או 03.12.2026')).toBe('עד 12.03.2026 או 03.12.2026');
  });

  it('turns other digits and hidden characters into plain text first', () => {
    expect(clean('code ٤٨٢٩١٣')).toBe('code [CODE]');
    expect(clean('050\u200b1234567')).toBe('[PHONE]');
  });

  it('does not touch text inside tags it already added', () => {
    expect(clean('https://www.1234567890.com/x')).toBe('[URL:1234567890.com]');
  });

  it('counts what it removed, without the values', () => {
    const counts: Counts = {};
    redact('call 050-1234567 or 052-7654321, mail a@b.co', user, counts);
    expect(counts).toEqual({ PHONE: 2, EMAIL: 1 });
  });
});

describe('truncate', () => {
  const words = (n: number, word: string) => Array.from({ length: n }, () => word).join(' ');

  it('leaves short text alone', () => {
    const text = 'short text' as RedactedText;
    expect(truncate(text)).toBe(text);
  });

  it('keeps the start, the end and the part around a link', () => {
    const text = [
      words(300, 'hello'),
      'click [URL:evil.example] now',
      words(300, 'world'),
      'bye',
    ].join(' ');
    const result = truncate(text as RedactedText) as string;
    expect(result.length).toBeLessThan(2200);
    expect(result.startsWith('hello')).toBe(true);
    expect(result.endsWith('bye')).toBe(true);
    expect(result).toContain('[URL:evil.example]');
    expect(result.split('\n[…]\n').length).toBe(3);
  });

  it('never cuts a tag in half', () => {
    const text = words(500, '[PHONE]') as RedactedText;
    for (const piece of (truncate(text) as string).split(/\s+/)) {
      if (piece !== '[…]') expect(piece).toBe('[PHONE]');
    }
  });
});

describe('checkPayload', () => {
  it('passes clean text', () => {
    expect(checkPayload('Subject: [NAME], verify your [CARD]', user)).toBeNull();
  });

  it('stops anything that slipped through', () => {
    expect(checkPayload('number 1234567', user)).toBe('long-number');
    expect(checkPayload('to a@b.co', user)).toBe('email');
    expect(checkPayload('go to https://x.example', user)).toBe('url');
    expect(checkPayload('page?id=5', user)).toBe('url');
    expect(checkPayload('a\u202eb', user)).toBe('hidden-characters');
    expect(checkPayload('hello itamar', user)).toBe('user-name');
    expect(checkPayload('x'.repeat(9000), user)).toBe('too-long');
  });
});
