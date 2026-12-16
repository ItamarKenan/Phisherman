// How old a domain is, from the public RDAP registry (rdap.org forwards to the right registry).
// Only the domain name is sent. Israeli domains (.il) have no RDAP data, so for them we get null.

const CACHE_KEY = 'rdap';
const KEEP_FOR = 7 * 24 * 60 * 60 * 1000;
const DAY = 24 * 60 * 60 * 1000;

type Cache = Record<string, { registered: string | null; checkedAt: number }>;

async function registrationDate(domain: string): Promise<string | null> {
  try {
    const response = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      signal: AbortSignal.timeout(5000),
      credentials: 'omit',
    });
    if (!response.ok) return null;
    const data = (await response.json()) as {
      events?: { eventAction?: string; eventDate?: string }[];
    };
    const event = data.events?.find((e) => e.eventAction === 'registration');
    return event?.eventDate ?? null;
  } catch {
    return null;
  }
}

// Days since each domain was registered, or null when the registry does not say.
export async function domainAges(domains: string[]): Promise<Record<string, number | null>> {
  const stored = await chrome.storage.local.get(CACHE_KEY);
  const cache = (stored[CACHE_KEY] as Cache | undefined) ?? {};
  const now = Date.now();
  const ages: Record<string, number | null> = {};

  for (const domain of domains) {
    let entry = cache[domain];
    if (!entry || now - entry.checkedAt > KEEP_FOR) {
      entry = { registered: await registrationDate(domain), checkedAt: now };
      cache[domain] = entry;
    }
    const time = entry.registered ? Date.parse(entry.registered) : NaN;
    ages[domain] = Number.isNaN(time) ? null : Math.floor((now - time) / DAY);
  }

  await chrome.storage.local.set({ [CACHE_KEY]: cache });
  return ages;
}
