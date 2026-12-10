// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import { markRow, reasonText, tooltip } from '../../src/content/badge.ts';
import type { ScanResult } from '../../src/core/types.ts';

const result: ScanResult = {
  threadId: 't1',
  score: 55,
  level: 'suspicious',
  reasons: [
    { id: 'brand-name', detail: 'PayPal' },
    { id: 'pressure', detail: 'urgent' },
  ],
};

beforeEach(() => {
  document.body.innerHTML = '<div class="y6"><span class="bog">Subject</span></div>';
});

describe('badge', () => {
  it('writes the reasons in English and Hebrew', () => {
    expect(tooltip(result, 'en')).toBe(
      'Phisherman: Suspicious (score 55)\n' +
        '• The sender calls itself PayPal, but the address is not from PayPal.\n' +
        '• Pressure wording: urgent.',
    );
    expect(tooltip(result, 'he').split('\n')[0]).toBe('Phisherman: חשוד (ציון 55)');
  });

  it('removes direction marks from file names', () => {
    expect(reasonText({ id: 'dangerous-file', detail: 'scan\u202Efdp.exe' }, 'en')).toContain(
      '(scanfdp.exe)',
    );
  });

  it('adds one badge and replaces it when the result changes', () => {
    const cell = document.querySelector('.y6')!;
    markRow(cell, result, 'en');
    markRow(cell, result, 'en');
    expect(cell.querySelectorAll('[data-phisherman]')).toHaveLength(1);

    markRow(cell, { ...result, score: 80, level: 'danger' }, 'en');
    const badges = cell.querySelectorAll('[data-phisherman]');
    expect(badges).toHaveLength(1);
    expect(badges[0]?.getAttribute('data-phisherman')).toBe('danger:80');
    expect(cell.firstElementChild).toBe(badges[0]);
  });

  it('does nothing for a clean row', () => {
    const cell = document.querySelector('.y6')!;
    markRow(cell, { ...result, score: 10, level: 'none' }, 'en');
    expect(cell.querySelector('[data-phisherman]')).toBeNull();
  });
});
