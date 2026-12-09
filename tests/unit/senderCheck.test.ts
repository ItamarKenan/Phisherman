import { describe, expect, it } from 'vitest';
import { isTrustedMailTab } from '../../src/background/senderCheck.ts';

const ID = 'abcdefghijklmnopabcdefghijklmnop';
const tab = { id: 7 };

describe('isTrustedMailTab', () => {
  it('accepts our content script in a Gmail tab', () => {
    expect(
      isTrustedMailTab({ id: ID, tab, url: 'https://mail.google.com/mail/u/0/#inbox' }, ID),
    ).toBe(true);
  });

  it('accepts our content script in an Outlook tab', () => {
    expect(isTrustedMailTab({ id: ID, tab, url: 'https://outlook.office.com/mail/' }, ID)).toBe(
      true,
    );
  });

  it('rejects another extension', () => {
    expect(isTrustedMailTab({ id: 'x'.repeat(32), tab, url: 'https://mail.google.com/' }, ID)).toBe(
      false,
    );
  });

  it('rejects a sender that is not in a tab (an extension page)', () => {
    expect(isTrustedMailTab({ id: ID, url: `chrome-extension://${ID}/popup.html` }, ID)).toBe(
      false,
    );
  });

  it('rejects a tab on any other site', () => {
    for (const url of [
      'https://example.com/',
      'https://mail.google.com.evil.example/',
      'https://accounts.google.com/',
      'http://mail.google.com/',
      'not a url',
    ]) {
      expect(isTrustedMailTab({ id: ID, tab, url }, ID)).toBe(false);
    }
  });

  it('rejects a missing sender or a missing url', () => {
    expect(isTrustedMailTab(undefined, ID)).toBe(false);
    expect(isTrustedMailTab({ id: ID, tab }, ID)).toBe(false);
  });
});
