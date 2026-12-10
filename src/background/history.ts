import type { History } from '../core/scan.ts';

const KEY = 'senders';

export async function loadHistory(): Promise<History> {
  const stored = await chrome.storage.local.get(KEY);
  return { senders: (stored[KEY] as History['senders'] | undefined) ?? {} };
}

export async function saveHistory(history: History): Promise<void> {
  await chrome.storage.local.set({ [KEY]: history.senders });
}
