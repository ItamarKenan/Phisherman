import type { History } from '../core/scan.ts';
import type { Trust } from '../core/types.ts';

const KEY = 'senders';
const TRUST_KEY = 'trust';

export async function loadHistory(): Promise<History> {
  const stored = await chrome.storage.local.get([KEY, TRUST_KEY]);
  return {
    senders: (stored[KEY] as History['senders'] | undefined) ?? {},
    trust: (stored[TRUST_KEY] as Record<string, Trust> | undefined) ?? {},
  };
}

// Only the senders list. Trust is changed by the user alone, through setTrust.
export async function saveHistory(history: History): Promise<void> {
  await chrome.storage.local.set({ [KEY]: history.senders });
}

export async function setTrust(email: string, trust: Trust | null): Promise<void> {
  const stored = await chrome.storage.local.get(TRUST_KEY);
  const all = (stored[TRUST_KEY] as Record<string, Trust> | undefined) ?? {};
  if (trust) all[email] = trust;
  else delete all[email];
  await chrome.storage.local.set({ [TRUST_KEY]: all });
}
