// How old a domain is, from the public RDAP registry (rdap.org forwards to the right registry).
// Only the domain name is sent. Israeli domains (.il) have no RDAP data, so for them we get null.

const CACHE_KEY = 'rdap';
const DAY = 24 * 60 * 60 * 1000;
const KEEP_FOUND = 30 * DAY;
const KEEP_NOT_FOUND = DAY;

type Cache = Record<string, { registered: string | null; checkedAt: number }>;

async function registrationDate(domain: string): Promise<string | null> {
  try {
    const response = await fetch(`https://rdap.org/domain/${encodeURIComponent(domain)}`, {
      headers: { Accept: 'application/rdap+json' },
      signal: AbortSignal.timeout(2500),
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

  const fresh = (domain: string) => {
    const entry = cache[domain];
    if (!entry) return false;
    return now - entry.checkedAt < (entry.registered ? KEEP_FOUND : KEEP_NOT_FOUND);
  };

  // The lookups run at the same time, so a message waits at most one timeout.
  const missing = domains.filter((domain) => !fresh(domain));
  const dates = await Promise.all(missing.map(registrationDate));
  missing.forEach((domain, i) => {
    cache[domain] = { registered: dates[i] ?? null, checkedAt: now };
  });
  if (missing.length > 0) await chrome.storage.local.set({ [CACHE_KEY]: cache });

  const ages: Record<string, number | null> = {};
  for (const domain of domains) {
    const registered = cache[domain]?.registered;
    const time = registered ? Date.parse(registered) : NaN;
    ages[domain] = Number.isNaN(time) ? null : Math.floor((now - time) / DAY);
  }
  return ages;
}
