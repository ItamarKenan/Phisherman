// What the user chose on the welcome page and in the options page.

export type Sensitivity = 'balanced' | 'strict';

// Raise this when the consent text changes, so the user is asked again.
export const CONSENT_VERSION = 1;

export interface Consent {
  choice: 'gemini' | 'local';
  version: number;
  at: number;
}

export interface Settings {
  enabled: boolean;
  gmail: boolean;
  outlook: boolean;
  sensitivity: Sensitivity;
  consent: Consent | null;
}

export const DEFAULT_SETTINGS: Settings = {
  enabled: true,
  gmail: true,
  outlook: true,
  sensitivity: 'balanced',
  consent: null,
};

// Settings come from storage, so anything missing or broken falls back to the default.
export function readSettings(raw: unknown): Settings {
  const stored = (typeof raw === 'object' && raw !== null ? raw : {}) as Partial<Settings>;
  const bool = (value: unknown, fallback: boolean) =>
    typeof value === 'boolean' ? value : fallback;

  let consent: Consent | null = null;
  const c = stored.consent;
  if (
    c &&
    (c.choice === 'gemini' || c.choice === 'local') &&
    typeof c.version === 'number' &&
    typeof c.at === 'number'
  ) {
    consent = { choice: c.choice, version: c.version, at: c.at };
  }

  return {
    enabled: bool(stored.enabled, DEFAULT_SETTINGS.enabled),
    gmail: bool(stored.gmail, DEFAULT_SETTINGS.gmail),
    outlook: bool(stored.outlook, DEFAULT_SETTINGS.outlook),
    sensitivity: stored.sensitivity === 'strict' ? 'strict' : 'balanced',
    consent,
  };
}

// Gemini may be called only after the user agreed to the current consent text.
export function geminiAllowed(settings: Settings): boolean {
  return settings.consent?.choice === 'gemini' && settings.consent.version === CONSENT_VERSION;
}

export function needsConsent(settings: Settings): boolean {
  return settings.consent === null || settings.consent.version !== CONSENT_VERSION;
}
