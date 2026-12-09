/**
 * Decides whether a message sender is one of our own content scripts running in a mail tab.
 * Kept free of `chrome.*` calls so it can be unit-tested.
 */

import { providerForHost } from '../core/config/hosts.ts';

export interface SenderLike {
  id?: string | undefined;
  url?: string | undefined;
  tab?: unknown;
}

/**
 * True only when the sender is this extension, is running inside a tab, and that tab's page is
 * served over HTTPS from a supported mail host.
 */
export function isTrustedMailTab(sender: SenderLike | undefined, extensionId: string): boolean {
  if (!sender || sender.id !== extensionId) return false;
  if (sender.tab === undefined || sender.tab === null) return false;
  if (!sender.url) return false;

  let url: URL;
  try {
    url = new URL(sender.url);
  } catch {
    return false;
  }
  return url.protocol === 'https:' && providerForHost(url.hostname) !== null;
}
