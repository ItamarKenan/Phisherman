// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import { parseMailTabMessage } from '../../src/core/messages.ts';
import { findRows, readAccount, readRows, subjectCell } from '../../src/content/outlook.ts';
import {
  openMessageId,
  panelPlace,
  readOpenMessage,
  realHref,
} from '../../src/content/outlookMessage.ts';

const inbox = readFileSync('tests/fixtures/outlook-inbox.html', 'utf8');
const message = readFileSync('tests/fixtures/outlook-message.html', 'utf8');
const THREAD = 'AQQkADAwATMwMAItZmFrZS0wMAoAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA1';

beforeEach(() => {
  document.body.innerHTML = inbox + message;
  document.title = 'Inbox - Dana Test -\u200f Outlook';
  history.replaceState(null, '', `/mail/0/inbox/id/${THREAD}`);
});

describe('Outlook list', () => {
  it('reads sender, subject, preview and files from each row', () => {
    const rows = readRows(document);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toEqual({
      threadId: THREAD,
      lastMessageId: 'AQAAfake1=',
      senderName: 'PayPal',
      senderEmail: 'security@paypa1-support.com',
      subject: 'Your account has been limited!!',
      snippet: 'Please confirm your details within 24 hours',
      attachments: ['Invoice.pdf.html'],
      unread: true,
    });
    expect(rows[1]?.unread).toBe(false);
    expect(rows[1]?.attachments).toEqual([]);
  });

  it('finds the row of a conversation and the place for the badge', () => {
    const [row] = findRows(THREAD);
    expect(row).toBeDefined();
    expect(subjectCell(row!)?.textContent).toBe('Your account has been limited!!');
  });

  it('builds a ROWS message that passes validation', () => {
    const rows = { type: 'ROWS', rows: readRows(document), account: readAccount() };
    expect(parseMailTabMessage(rows)).toEqual(rows);
  });

  it('reads the account from the folder list and the title', () => {
    expect(readAccount()).toEqual({ name: 'Dana Test', email: 'dana.test@outlook.com' });
  });
});

describe('Outlook open message', () => {
  it('reads the expanded message', () => {
    expect(openMessageId()).toBe('QAF/test1AA');
    const open = readOpenMessage();
    expect(open).toMatchObject({
      threadId: THREAD,
      messageId: 'QAF/test1AA',
      senderName: 'PayPal',
      senderEmail: 'security@paypa1-support.com',
      subject: 'Your account has been limited!!',
      attachments: ['Invoice.pdf.html'],
      notice: "We can't verify that this email came from the sender.",
    });
    expect(open?.links).toEqual([
      { text: 'www.paypal.com', href: 'https://paypa1-support.com/login' },
    ]);
    expect(open?.body).toContain('your account has been limited');
    const message = { type: 'MESSAGE', message: open, account: readAccount() };
    expect(parseMailTabMessage(message)).toEqual(message);
  });

  it('takes the address from the list when the message shows only the name', () => {
    document.getElementById('MSG_QAF/test1AA_FROM')!.textContent = 'PayPal';
    expect(readOpenMessage()).toMatchObject({
      senderName: 'PayPal',
      senderEmail: 'security@paypa1-support.com',
    });
  });

  it('puts the panel above the body', () => {
    expect(panelPlace('QAF/test1AA')?.id).toBe('UniqueMessageBody_1');
    expect(panelPlace('QAF/old00AA')).toBeNull();
  });

  it('reads nothing in the sent folder', () => {
    history.replaceState(null, '', `/mail/0/sentitems/id/${THREAD}`);
    expect(readOpenMessage()).toBeNull();
  });

  it('unwraps Safe Links and leaves other links alone', () => {
    expect(
      realHref('https://nam02.safelinks.protection.outlook.com/?url=https%3A%2F%2Fexample.com%2Fa'),
    ).toBe('https://example.com/a');
    expect(realHref('https://example.com/b')).toBe('https://example.com/b');
  });
});
