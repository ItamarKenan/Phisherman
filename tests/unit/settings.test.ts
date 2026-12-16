import { describe, expect, it } from 'vitest';
import { levelOf } from '../../src/core/scan.ts';
import {
  CONSENT_VERSION,
  DEFAULT_SETTINGS,
  geminiAllowed,
  needsConsent,
  readSettings,
} from '../../src/core/settings.ts';

describe('readSettings', () => {
  it('falls back to the defaults for missing or broken values', () => {
    expect(readSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(readSettings({ enabled: 'yes', sensitivity: 'loud', consent: { choice: 'x' } })).toEqual(
      DEFAULT_SETTINGS,
    );
  });

  it('keeps valid values', () => {
    const consent = { choice: 'gemini', version: CONSENT_VERSION, at: 5 } as const;
    const settings = readSettings({ gmail: false, sensitivity: 'strict', consent });
    expect(settings).toEqual({ ...DEFAULT_SETTINGS, gmail: false, sensitivity: 'strict', consent });
  });
});

describe('consent', () => {
  it('allows Gemini only after agreeing to the current text', () => {
    const at = 1;
    expect(geminiAllowed(DEFAULT_SETTINGS)).toBe(false);
    expect(needsConsent(DEFAULT_SETTINGS)).toBe(true);

    const agreed = {
      ...DEFAULT_SETTINGS,
      consent: { choice: 'gemini' as const, version: CONSENT_VERSION, at },
    };
    expect(geminiAllowed(agreed)).toBe(true);
    expect(needsConsent(agreed)).toBe(false);

    const old = {
      ...DEFAULT_SETTINGS,
      consent: { choice: 'gemini' as const, version: CONSENT_VERSION - 1, at },
    };
    expect(geminiAllowed(old)).toBe(false);
    expect(needsConsent(old)).toBe(true);

    const local = {
      ...DEFAULT_SETTINGS,
      consent: { choice: 'local' as const, version: CONSENT_VERSION, at },
    };
    expect(geminiAllowed(local)).toBe(false);
    expect(needsConsent(local)).toBe(false);
  });
});

describe('levelOf', () => {
  it('uses lower thresholds in strict mode', () => {
    expect(levelOf(35)).toBe('none');
    expect(levelOf(35, 'strict')).toBe('suspicious');
    expect(levelOf(65)).toBe('suspicious');
    expect(levelOf(65, 'strict')).toBe('danger');
    expect(levelOf(70)).toBe('danger');
  });
});
