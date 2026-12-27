import { describe, expect, it } from 'vitest';
import {
  LEARNING_SENDERS,
  looksRandom,
  rememberSender,
  scanRow,
  type History,
} from '../../src/core/scan.ts';
import type { InboxRow } from '../../src/core/types.ts';

function row(changes: Partial<InboxRow> = {}): InboxRow {
  return {
    threadId: 't1',
    lastMessageId: 'm1',
    senderName: 'Dana Levi',
    senderEmail: 'dana@example.org',
    subject: 'Notes from the meeting',
    snippet: 'Here are the notes we talked about',
    attachments: [],
    unread: true,
    ...changes,
  };
}

const newUser = (): History => ({ senders: {} });

// A history that is past the learning period.
function usedHistory(): History {
  const history = newUser();
  for (let i = 0; i < LEARNING_SENDERS; i++) {
    history.senders[`person${i}@example.net`] = { name: `person${i}`, firstSeen: 0 };
  }
  return history;
}

const ids = (r: InboxRow, history = newUser()) => scanRow(r, history).reasons.map((x) => x.id);

describe('scanRow', () => {
  it('leaves an ordinary message alone', () => {
    const result = scanRow(row(), usedHistory());
    expect(result).toEqual({ threadId: 't1', score: 0, level: 'none', reasons: [] });
  });

  it('flags a brand name from a foreign domain', () => {
    const result = scanRow(
      row({ senderName: 'בנק לאומי', senderEmail: 'service@gmail.com' }),
      newUser(),
    );
    expect(result.reasons).toContainEqual({ id: 'brand-name', detail: 'Bank Leumi' });
    expect(result.level).toBe('suspicious');
  });

  it('does not flag a brand writing from its own domain', () => {
    expect(ids(row({ senderName: 'PayPal', senderEmail: 'service@mail.paypal.com' }))).toEqual([]);
    expect(ids(row({ senderName: 'Google', senderEmail: 'no-reply@accounts.google.com' }))).toEqual(
      [],
    );
    // Israel Post sends from postil.co.il, which is registered to Israel Postal Company Ltd.
    expect(ids(row({ senderName: 'Israel Post', senderEmail: 'noreply@postil.co.il' }))).toEqual(
      [],
    );
  });

  it('matches short brand names only when they are the whole name', () => {
    expect(ids(row({ senderName: 'Max', senderEmail: 'x@gmail.com' }))).toContain('brand-name');
    expect(ids(row({ senderName: 'Max Cohen', senderEmail: 'max@gmail.com' }))).toEqual([]);
  });

  it('flags an organisation name from free mail', () => {
    expect(ids(row({ senderName: 'Security Team', senderEmail: 'sec.team@gmail.com' }))).toContain(
      'org-free-mail',
    );
    expect(ids(row({ senderName: 'Security Team', senderEmail: 'security@bgu.ac.il' }))).toEqual(
      [],
    );
  });

  it('flags lookalike and foreign-letter domains', () => {
    expect(ids(row({ senderEmail: 'info@paypa1.com' }))).toContain('lookalike');
    expect(ids(row({ senderEmail: 'info@xn--pypal-4ve.com' }))).toEqual(['foreign-letters']);
  });

  it('flags risky endings and random addresses', () => {
    expect(ids(row({ senderEmail: 'news@shop.xyz' }))).toContain('risky-tld');
    expect(ids(row({ senderEmail: 'k7q2x9a@mail-srv81.net' }))).toContain('random-address');
    expect(ids(row({ senderEmail: 'john1985@example.org' }))).toEqual([]);
  });

  it('flags a known name from a new address after the learning period', () => {
    const history = usedHistory();
    rememberSender(history, row({ senderName: 'Dana Levi', senderEmail: 'dana@company.co.il' }), 0);

    const fake = row({ senderName: 'Levi  Dana', senderEmail: 'dana.levi@gmail.com' });
    expect(scanRow(fake, history).reasons).toContainEqual({
      id: 'known-name-new-address',
      detail: 'dana@company.co.il',
    });

    // Same company, another address: not flagged.
    expect(ids(row({ senderEmail: 'd.levi@company.co.il' }), history)).toEqual([]);
  });

  it("flags a second free mail address with a contact's name", () => {
    const history = usedHistory();
    rememberSender(
      history,
      row({ senderName: 'Dana Levi', senderEmail: 'dana.levi@gmail.com' }),
      0,
    );
    const fake = row({ senderName: 'ד"ר Dana Levi', senderEmail: 'danalevi.office@gmail.com' });
    expect(ids(fake, history)).toContain('known-name-new-address');
  });

  it('stops once the user said both addresses are the same person', () => {
    const history = usedHistory();
    rememberSender(history, row({ senderName: 'Dana Levi', senderEmail: 'dana@company.co.il' }), 0);
    history.links = { 'dana.levi@gmail.com': ['dana@company.co.il'] };
    const other = row({ senderName: 'Dana Levi', senderEmail: 'dana.levi@gmail.com' });
    expect(ids(other, history)).not.toContain('known-name-new-address');
  });

  it('waits for the learning period before using history', () => {
    const history = newUser();
    rememberSender(history, row({ senderEmail: 'dana@company.co.il' }), 0);
    expect(ids(row({ senderEmail: 'dana.levi@gmail.com', subject: 'Re: lunch' }), history)).toEqual(
      [],
    );
  });

  it('flags a reply from someone we never saw', () => {
    expect(ids(row({ subject: 'RE: your order' }), usedHistory())).toContain('fake-reply');
    expect(ids(row({ subject: 'תשובה: הזמנה' }), usedHistory())).toContain('fake-reply');

    const history = usedHistory();
    rememberSender(history, row(), 0);
    expect(ids(row({ threadId: 't2', subject: 'Re: notes' }), history)).toEqual([]);
  });

  it('scores pressure wording higher when it is of two kinds', () => {
    const one = scanRow(row({ subject: 'Urgent: please read' }), newUser());
    const two = scanRow(
      row({ subject: 'Your account has been suspended, verify within 24 hours' }),
      newUser(),
    );
    expect(one.score).toBe(10);
    expect(two.score).toBe(20);
  });

  it('flags a brand mentioned by an unknown sender', () => {
    expect(ids(row({ subject: 'Your PayPal receipt' }))).toContain('brand-mention');
    expect(ids(row({ subject: 'Your PayPal receipt', senderEmail: 'service@paypal.com' }))).toEqual(
      [],
    );
    expect(ids(row({ subject: 'Meeting with the groups' }))).toEqual([]); // "ups" is not a word here
  });

  it('flags many exclamation marks', () => {
    expect(ids(row({ subject: 'Act fast!!' }))).toContain('exclamations');
    expect(ids(row({ subject: 'Hi! See you! Bye' }))).toEqual([]);
  });

  it('flags dangerous attachments', () => {
    expect(ids(row({ attachments: ['invoice.pdf.html'] }))).toEqual([
      'double-extension',
      'dangerous-file',
    ]);
    expect(ids(row({ attachments: ['setup.exe'] }))).toEqual(['dangerous-file']);
    expect(ids(row({ attachments: ['budget.xlsm'] }))).toEqual(['macro-file']);
    expect(ids(row({ attachments: ['scan\u202Efdp.exe'] }))).toContain('double-extension');
    expect(ids(row({ attachments: ['report.final.pdf', 'photo.jpg', 'notes.'] }))).toEqual([]);
  });

  it('marks a strong combination as dangerous', () => {
    const result = scanRow(
      row({
        senderName: 'PayPal Security',
        senderEmail: 'security@paypa1-support.com',
        subject: 'Your account has been limited',
        attachments: ['Invoice.pdf.exe'],
      }),
      newUser(),
    );
    expect(result.level).toBe('danger');
    expect(result.score).toBe(100);
  });
});

describe('looksRandom', () => {
  it.each(['k7q2x9a', 'a8f7d6s5g4', 'xkcdqwrtz'])('%s looks random', (text) => {
    expect(looksRandom(text)).toBe(true);
  });

  it.each(['john1985', 'noreply', 'support', 'dana.levi', 'mail-srv81'])('%s does not', (text) => {
    expect(looksRandom(text)).toBe(false);
  });
});

describe('rememberSender', () => {
  it('keeps the first name seen and ignores rows without an address', () => {
    const history = newUser();
    rememberSender(history, row({ senderName: 'Dana  LEVI' }), 5);
    rememberSender(history, row({ senderName: 'Someone else' }), 9);
    rememberSender(history, row({ senderEmail: '' }), 9);
    expect(history.senders).toEqual({
      'dana@example.org': { name: 'dana levi', firstSeen: 5, firstThread: 't1' },
    });
  });
});
