/**
 * The mail hosts Phisherman runs on.
 * The manifest and the service worker's sender checks both read from here.
 */

export type Provider = 'gmail' | 'outlook';

export const MAIL_HOSTS: Readonly<Record<string, Provider>> = {
  'mail.google.com': 'gmail',
  'outlook.live.com': 'outlook',
  'outlook.office.com': 'outlook',
  'outlook.office365.com': 'outlook',
  'outlook.cloud.microsoft': 'outlook',
};

/** Match patterns for the content script. */
export const MAIL_MATCH_PATTERNS: readonly string[] = Object.keys(MAIL_HOSTS).map(
  (host) => `https://${host}/*`,
);

/** Returns the provider for a page hostname, or null when the page is not a supported mail host. */
export function providerForHost(hostname: string): Provider | null {
  return MAIL_HOSTS[hostname.toLowerCase()] ?? null;
}
