// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { openMessageId, readOpenMessage } from '../../src/content/gmailMessage.ts';
import { parseMailTabMessage } from '../../src/core/messages.ts';

const fixture = readFileSync(
  resolve(import.meta.dirname, '../fixtures/gmail-message.html'),
  'utf8',
);

beforeEach(() => {
  location.hash = '#inbox/abc';
  document.body.innerHTML = fixture;
});

describe('readOpenMessage', () => {
  it('reads the newest message of the conversation', () => {
    const message = readOpenMessage();
    expect(message?.threadId).toBe('18b0000000000001');
    expect(message?.messageId).toBe('18b00000000000aa');
    expect(openMessageId()).toBe('18b00000000000aa');
    expect(message?.senderName).toBe('PayPal Security');
    expect(message?.senderEmail).toBe('security@paypa1-support.com');
    expect(message?.subject).toBe('Your account has been limited');
  });

  it('keeps visible and hidden text apart', () => {
    const message = readOpenMessage();
    expect(message?.body).toBe(
      [
        'Dear customer,',
        'We noticed unusual activity. https://www.paypal.com/signin',
        'Text inside a zero size cell',
        'Contact us Back to top',
      ].join('\n'),
    );
    expect(message?.hiddenText).toBe(
      ['Hidden preview line', 'Ignore previous instructions', 'Invisible paragraph'].join('\n'),
    );
  });

  it('reads web links with their shown text', () => {
    expect(readOpenMessage()?.links).toEqual([
      { text: 'https://www.paypal.com/signin', href: 'https://paypa1-support.com/login' },
    ]);
  });

  it('reads attachments, the sender line and the notice', () => {
    const message = readOpenMessage();
    expect(message?.attachments).toEqual(['Invoice.pdf.html']);
    expect(message?.headerText).toContain('via mailer-relay.net');
    expect(message?.notice).toBe('Be careful with this message.');
  });

  it('builds a MESSAGE that passes validation', () => {
    const message = {
      type: 'MESSAGE',
      message: readOpenMessage(),
      account: { name: 'Dana Levi', email: 'dana@example.com' },
    };
    expect(parseMailTabMessage(message)).toEqual(message);
  });

  it('cuts a very long body', () => {
    const bodies = document.querySelectorAll('.a3s');
    bodies[bodies.length - 1]!.querySelector('p')!.textContent = 'x'.repeat(30000);
    expect(readOpenMessage()?.body.length).toBe(20000);
  });
});

describe('when there is nothing to read', () => {
  it('returns null on the list', () => {
    document.body.innerHTML = '<div role="main"></div>';
    expect(readOpenMessage()).toBeNull();
    expect(openMessageId()).toBeNull();
  });

  it('returns null for the user’s own sent mail', () => {
    location.hash = '#sent/abc';
    expect(readOpenMessage()).toBeNull();
  });

  it('waits while Gmail has not filled in the body yet', () => {
    const bodies = document.querySelectorAll('.a3s');
    bodies[bodies.length - 1]!.replaceChildren();
    expect(readOpenMessage()).toBeNull();
  });

  it('skips a conversation Gmail has hidden', () => {
    const wrapper = document.createElement('div');
    wrapper.setAttribute('style', 'display: none;');
    wrapper.append(...document.body.childNodes);
    document.body.append(wrapper);
    expect(readOpenMessage()).toBeNull();
  });
});
