// Every installed copy shares one project key, so each copy keeps its own use well below
// the project's limits: a few requests a minute and a fixed number a day.

const KEY = 'geminiUse';
export const PER_MINUTE = 10;
export const PER_DAY = 250;

interface Use {
  day: string;
  today: number;
  minute: number;
  thisMinute: number;
}

async function load(): Promise<Use> {
  const stored = await chrome.storage.local.get(KEY);
  const now = new Date();
  const use = (stored[KEY] as Use | undefined) ?? { day: '', today: 0, minute: 0, thisMinute: 0 };
  const day = now.toISOString().slice(0, 10);
  const minute = Math.floor(now.getTime() / 60000);
  if (use.day !== day) Object.assign(use, { day, today: 0 });
  if (use.minute !== minute) Object.assign(use, { minute, thisMinute: 0 });
  return use;
}

export async function leftToday(): Promise<number> {
  return PER_DAY - (await load()).today;
}

// Takes one request from the budget, or returns false when there is none left.
export async function takeRequest(): Promise<boolean> {
  const use = await load();
  if (use.today >= PER_DAY || use.thisMinute >= PER_MINUTE) return false;
  use.today++;
  use.thisMinute++;
  await chrome.storage.local.set({ [KEY]: use });
  return true;
}
