// What the dashboard shows, kept per mail account: scores, domains and finding ids only,
// never text from the messages.

import { maskEmail } from '../core/stats.ts';
import type { AccountInfo, RowSeen, ScanResult, StatRecord, UserLabel } from '../core/types.ts';

const KEEP = 90 * 24 * 60 * 60 * 1000;

type PerAccount<T> = Record<string, Record<string, T>>;

async function read<T>(key: string): Promise<T | undefined> {
  const stored = await chrome.storage.local.get(key);
  return stored[key] as T | undefined;
}

// A short id for the account, so the address itself is not used as a key.
export async function accountId(email: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(email.toLowerCase()));
  return [...new Uint8Array(hash)]
    .slice(0, 8)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function noteAccount(
  id: string,
  provider: AccountInfo['provider'],
  email: string,
): Promise<void> {
  if (!email) return;
  const accounts = (await read<Record<string, AccountInfo>>('accounts')) ?? {};
  if (accounts[id]) return;
  accounts[id] = { provider, masked: maskEmail(email), firstSeen: Date.now() };
  await chrome.storage.local.set({ accounts });
}

export async function noteRows(id: string, results: ScanResult[], now: number): Promise<void> {
  const log = (await read<PerAccount<RowSeen>>('rowLog')) ?? {};
  const rows = (log[id] ??= {});
  let changed = false;

  for (const result of results) {
    const old = rows[result.threadId];
    if (old?.score === result.score) continue;
    rows[result.threadId] = { at: old?.at ?? now, score: result.score };
    changed = true;
  }
  if (!changed) return;

  for (const [threadId, row] of Object.entries(rows)) {
    if (now - row.at > KEEP) delete rows[threadId];
  }
  await chrome.storage.local.set({ rowLog: log });
}

// The score the row had in the list, before the message was opened.
export async function rowScore(id: string, threadId: string): Promise<number | null> {
  const log = await read<PerAccount<RowSeen>>('rowLog');
  return log?.[id]?.[threadId]?.score ?? null;
}

// Saves the record and returns the user's label, which is kept when a message is opened again.
export async function saveRecord(id: string, record: StatRecord): Promise<UserLabel | null> {
  const all = (await read<PerAccount<StatRecord>>('records')) ?? {};
  const records = (all[id] ??= {});
  const old = records[record.messageId];
  if (old) {
    record.userLabel = old.userLabel;
    record.analyzedAt = old.analyzedAt;
  }
  records[record.messageId] = record;

  for (const [messageId, saved] of Object.entries(records)) {
    if (record.analyzedAt - saved.analyzedAt > KEEP) delete records[messageId];
  }
  await chrome.storage.local.set({ records: all });
  return record.userLabel;
}

export async function setLabel(id: string, messageId: string, label: UserLabel | null) {
  const all = await read<PerAccount<StatRecord>>('records');
  const record = all?.[id]?.[messageId];
  if (!all || !record) return;
  record.userLabel = label;
  await chrome.storage.local.set({ records: all });
}
