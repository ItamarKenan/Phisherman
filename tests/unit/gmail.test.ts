// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { readAccount, readRow, readRows } from '../../src/content/gmail.ts';
import { parseMailTabMessage } from '../../src/core/messages.ts';

const fixture = readFileSync(resolve(import.meta.dirname, '../fixtures/gmail-inbox.html'), 'utf8');

beforeEach(() => {
  document.body.innerHTML = fixture;
});

describe('readRows', () => {
  it('reads every row that has a thread id', () => {
    const rows = readRows(document);
    expect(rows.map((row) => row.threadId)).toEqual(['18a0000000000001', '18a0000000000002']);
  });

  it('reads an unread row with an attachment', () => {
    const [row] = readRows(document);
    expect(row).toEqual({
      threadId: '18a0000000000001',
      lastMessageId: '18a0000000000001',
      senderName: 'PayPal Security',
      senderEmail: 'security@paypa1-support.com',
      subject: 'Your account has been limited',
      snippet: 'Please verify your details within 24 hours to avoid suspension',
      attachments: ['Invoice_2026.pdf.exe'],
      unread: true,
    });
  });

  it('takes the visible sender, not the hidden copy', () => {
    const [row] = readRows(document);
    expect(row?.senderName).not.toBe('Hidden copy');
    expect(row?.senderEmail).not.toBe('hidden@example.com');
  });

  it('takes the first person in a conversation and strips the snippet dash', () => {
    const row = readRows(document)[1];
    expect(row?.senderEmail).toBe('dana@example.org');
    expect(row?.snippet).toBe('Sounds good, see you then');
    expect(row?.attachments).toEqual([]);
    expect(row?.unread).toBe(false);
  });

  it('builds a ROWS message that passes validation', () => {
    const account = { name: 'Dana Levi', email: 'dana@example.org' };
    const message = { type: 'ROWS', rows: readRows(document), account };
    expect(parseMailTabMessage(message)).toEqual(message);
  });
});

describe('hidden lists', () => {
  it('skips rows of a list Gmail has hidden', () => {
    document.querySelector('table')!.parentElement!.setAttribute('style', 'display: none;');
    expect(readRows(document)).toEqual([]);
  });
});

describe('readRow', () => {
  it('returns null for a row without a thread id', () => {
    const rows = document.querySelectorAll('tr.zA');
    expect(readRow(rows[2]!)).toBeNull();
  });

  it('cuts very long text', () => {
    const subject = document.querySelector('span.bog')!;
    subject.textContent = 'x'.repeat(5000);
    expect(readRows(document)[0]?.subject).toHaveLength(1000);
  });
});

describe('readAccount', () => {
  it('reads the name and address from the account button', () => {
    document.body.replaceChildren();
    const button = document.createElement('a');
    button.href = 'https://accounts.google.com/SignOutOptions';
    button.setAttribute(
      'aria-label',
      'Google Account: \u202bדנה לוי\u202c\u200e  \n(Dana.Levi@example.com), signed in',
    );
    document.body.append(button);
    expect(readAccount()).toEqual({ name: 'דנה לוי', email: 'dana.levi@example.com' });
  });

  it('falls back to the address in the page title', () => {
    document.body.replaceChildren();
    document.title = 'Inbox (3) - dana@example.com - Gmail';
    expect(readAccount()).toEqual({ name: '', email: 'dana@example.com' });
  });
});
