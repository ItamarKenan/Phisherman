import { describe, expect, it } from 'vitest';
import { MAIL_MATCH_PATTERNS, providerForHost } from '../../src/core/config/hosts.ts';

describe('providerForHost', () => {
  it('recognises Gmail', () => {
    expect(providerForHost('mail.google.com')).toBe('gmail');
  });

  it('recognises every Outlook host', () => {
    for (const host of [
      'outlook.live.com',
      'outlook.office.com',
      'outlook.office365.com',
      'outlook.cloud.microsoft',
    ]) {
      expect(providerForHost(host)).toBe('outlook');
    }
  });

  it('ignores case', () => {
    expect(providerForHost('MAIL.GOOGLE.COM')).toBe('gmail');
  });

  it('rejects other Google and Microsoft hosts and lookalikes', () => {
    for (const host of [
      'google.com',
      'accounts.google.com',
      'mail.google.com.evil.example',
      'evil-mail.google.com',
      'outlook.com',
      'outlook.live.com.evil.example',
      '',
    ]) {
      expect(providerForHost(host)).toBeNull();
    }
  });
});

describe('MAIL_MATCH_PATTERNS', () => {
  it('contains one https pattern per supported host and nothing broader', () => {
    expect(MAIL_MATCH_PATTERNS).toHaveLength(5);
    for (const pattern of MAIL_MATCH_PATTERNS) {
      expect(pattern).toMatch(/^https:\/\/[a-z0-9.]+\/\*$/);
      expect(pattern).not.toContain('*.');
    }
  });
});
