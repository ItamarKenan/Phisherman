import type { Account, InboxRow } from '../core/types.ts';

// Gmail class names, checked against the live inbox on 2026-12-20.
// Gmail changes these from time to time, so they are all kept here in one place.
const ROW = 'tr.zA';
const UNREAD_ROW = 'zE';
const SENDER = '.yW span[email]'; // a second, hidden copy sits under .afn
const SUBJECT = 'span.bog';
const SNIPPET = 'span.y2';
const ATTACHMENT = '.brd .brc[title]';
const THREAD = '[data-legacy-thread-id]';
const SUBJECT_CELL = '.y6';
// Gmail keeps lists you left in the page and hides them with an inline style.
export const HIDDEN = '[style*="display: none"]';

const MAX_SUBJECT = 1000;
const MAX_SNIPPET = 500;
const MAX_ATTACHMENTS = 20;

export function clean(text: string | null | undefined, max: number): string {
  return (text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
}

export function readRow(row: Element): InboxRow | null {
  const thread = row.querySelector(THREAD);
  const threadId = thread?.getAttribute('data-legacy-thread-id');
  if (!thread || !threadId) return null;

  // A conversation can list several people here. We take the first one.
  const sender = row.querySelector(SENDER);

  // Gmail puts " - " in front of the snippet.
  const snippet = clean(row.querySelector(SNIPPET)?.textContent, MAX_SNIPPET).replace(
    /^[-–]\s*/,
    '',
  );

  const attachments = [...row.querySelectorAll(ATTACHMENT)]
    .map((chip) => clean(chip.getAttribute('title'), 300))
    .filter((name) => name !== '')
    .slice(0, MAX_ATTACHMENTS);

  return {
    threadId,
    lastMessageId: thread.getAttribute('data-legacy-last-message-id') ?? '',
    senderName: clean(sender?.getAttribute('name'), 300),
    senderEmail: clean(sender?.getAttribute('email'), 320).toLowerCase(),
    subject: clean(row.querySelector(SUBJECT)?.textContent, MAX_SUBJECT),
    snippet,
    attachments,
    unread: row.classList.contains(UNREAD_ROW),
  };
}

export function readRows(root: ParentNode): InboxRow[] {
  const rows: InboxRow[] = [];
  for (const element of root.querySelectorAll(ROW)) {
    if (element.closest(HIDDEN)) continue;
    const row = readRow(element);
    if (row) rows.push(row);
  }
  return rows;
}

export function findRows(threadId: string): Element[] {
  return [...document.querySelectorAll(ROW)].filter(
    (row) => row.querySelector(THREAD)?.getAttribute('data-legacy-thread-id') === threadId,
  );
}

export function subjectCell(row: Element): Element | null {
  return row.querySelector(SUBJECT_CELL);
}

// In these folders the name in the list is the recipient, not the sender.
export function isOwnMailView(): boolean {
  return /^#(sent|drafts|scheduled|outbox)\b/.test(location.hash);
}

// Calls onNewRows with rows that were not reported before, and onChange after every change in
// the page. Gmail builds the list after the page loads and rebuilds it on every folder change,
// so the whole page is watched.
export function watchGmail(onNewRows: (rows: InboxRow[]) => void, onChange: () => void): void {
  const seen = new Set<string>();
  let timer: ReturnType<typeof setTimeout> | undefined;

  const check = () => {
    onChange();
    if (isOwnMailView()) return;

    const fresh = readRows(document).filter((row) => {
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

// The signed-in account, from the account button: "Google Account: Name (address), ...".
export function readAccount(): Account {
  const label =
    document
      .querySelector('a[href^="https://accounts.google.com/"][aria-label*="@"]')
      ?.getAttribute('aria-label') ?? '';
  const email =
    label.match(/\(([^()\s]+@[^()\s]+)\)/)?.[1] ??
    document.title.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/)?.[0] ??
    '';
  const colon = label.indexOf(':');
  const bracket = label.indexOf('(');
  const name = colon !== -1 && bracket > colon ? label.slice(colon + 1, bracket) : '';
  return {
    name: clean(name.replace(/[\u200e\u200f\u202a-\u202e]/g, ''), 200),
    email: clean(email, 320).toLowerCase(),
  };
}
