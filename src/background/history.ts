import type { History } from '../core/scan.ts';
import type { Trust } from '../core/types.ts';

const KEY = 'senders';
const TRUST_KEY = 'trust';
const LINKS_KEY = 'links';

export async function loadHistory(): Promise<History> {
  const stored = await chrome.storage.local.get([KEY, TRUST_KEY, LINKS_KEY]);
  return {
    senders: (stored[KEY] as History['senders'] | undefined) ?? {},
    trust: (stored[TRUST_KEY] as Record<string, Trust> | undefined) ?? {},
    links: (stored[LINKS_KEY] as Record<string, string[]> | undefined) ?? {},
  };
}

// Only the senders list. Trust and links are changed by the user alone, below.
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

// The user said both addresses belong to one person, so the name check no longer compares them.
export async function linkAddresses(a: string, b: string): Promise<void> {
  const stored = await chrome.storage.local.get(LINKS_KEY);
  const links = (stored[LINKS_KEY] as Record<string, string[]> | undefined) ?? {};
  links[a] = [...new Set([...(links[a] ?? []), b])];
  links[b] = [...new Set([...(links[b] ?? []), a])];
  await chrome.storage.local.set({ [LINKS_KEY]: links });
}
