import { describe, expect, it } from 'vitest';
import {
  editDistance,
  hasForeignLetters,
  imitatedDomain,
  skeleton,
} from '../../src/core/domains.ts';

describe('imitatedDomain', () => {
  it.each([
    ['paypa1.com', 'paypal.com'],
    ['rnicrosoft.com', 'microsoft.com'],
    ['mail.paypal-secure.com', 'paypal.com'],
    ['paypal.xyz', 'paypal.com'],
    ['bankleurni.co.il', 'bankleumi.co.il'],
    ['netfilx.com', 'netflix.com'],
    ['linkedln.com', 'linkedin.com'],
  ])('%s imitates %s', (host, domain) => {
    expect(imitatedDomain(host)).toBe(domain);
  });

  it.each([
    'paypal.com',
    'mail.paypal.com',
    'bgu.ac.il',
    'post.bgu.ac.il',
    'mail.com',
    'gmail.com',
    'my-office.co.il',
    'live-news.com',
    'example.org',
    'technion.ac.il',
  ])('%s is not a lookalike', (host) => {
    expect(imitatedDomain(host)).toBeNull();
  });
});

describe('helpers', () => {
  it('folds look-alike characters', () => {
    expect(skeleton('rnicr0s0ft')).toBe('microsoft');
  });

  it('counts a swap of two letters as one edit', () => {
    expect(editDistance('netflix', 'netfilx')).toBe(1);
    expect(editDistance('paypal', 'paypal')).toBe(0);
    expect(editDistance('abc', 'xyz')).toBe(3);
  });

  it('finds punycode and foreign letters', () => {
    expect(hasForeignLetters('xn--pypal-4ve.com')).toBe(true);
    expect(hasForeignLetters('pаypal.com')).toBe(true); // Cyrillic а
    expect(hasForeignLetters('paypal.com')).toBe(false);
  });
});
