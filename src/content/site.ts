// What the content script needs from a mail site. Gmail and Outlook fill it in their own files.

import type { Provider } from '../core/config/hosts.ts';
import type { Account, InboxRow, OpenMessage } from '../core/types.ts';
import * as gmail from './gmail.ts';
import * as gmailMessage from './gmailMessage.ts';
import * as outlook from './outlook.ts';
import * as outlookMessage from './outlookMessage.ts';

export interface Site {
  readRows(root: ParentNode): InboxRow[];
  findRows(threadId: string): Element[];
  subjectCell(row: Element): Element | null;
  isOwnMailView(): boolean;
  readAccount(): Account;
  openMessageId(): string | null;
  readOpenMessage(): OpenMessage | null;
  panelPlace(messageId: string): Element | null;
}

export const SITES: Record<Provider, Site> = {
  gmail: { ...gmail, ...gmailMessage },
  outlook: { ...outlook, ...outlookMessage },
};

// Calls onNewRows with rows that were not reported before, and onChange after every change in
// the page. Both sites build the list after the page loads and rebuild it on every folder
// change, so the whole page is watched.
export function watchPage(
  site: Site,
  onNewRows: (rows: InboxRow[]) => void,
  onChange: () => void,
): void {
  const seen = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const check = () => {
    onChange();
    if (site.isOwnMailView()) return;

    const fresh = site.readRows(document).filter((row) => {
      const key = `${row.threadId}:${row.lastMessageId}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (fresh.length > 0) onNewRows(fresh);
  };

  new MutationObserver(() => {
    clearTimeout(timer);
    timer = setTimeout(check, 300);
  }).observe(document.body, { childList: true, subtree: true });

  check();
}
