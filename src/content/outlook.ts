import type { Account, InboxRow } from '../core/types.ts';
import { clean } from './gmail.ts';

// Outlook on the web, checked against the live site on 2026-12-30. Its class names are generated
// and change with every release, so only roles, ids and data attributes are used here.
const ROW = '[data-app-section="MessageList"] [role="option"][data-convid]';
const SENDER = 'span[title*="@"]'; // the address is in the title, the name is the text
const MAILBOX = '[id^="primaryMailboxRoot_"]'; // the account in the folder list
const UNREAD = /^(unread|לא נקרא)/i; // how the row's label starts
const FILE = /\.[a-z0-9]{2,5}$/i;

const MAX_SUBJECT = 1000;
const MAX_SNIPPET = 500;
const MAX_ATTACHMENTS = 20;

// The text pieces of a row in order: subject, then the preview line. The sender, the time and
// the file names all carry a title, so they are left out.
function textParts(row: Element): Element[] {
  return [...row.querySelectorAll('span')].filter(
    (span) =>
      !span.closest('[title]') &&
      [...span.childNodes].some(
        (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim(),
      ),
  );
}

export function readRow(row: Element): InboxRow | null {
  const threadId = row.getAttribute('data-convid');
  if (!threadId) return null;

  const sender = row.querySelector(SENDER);
  const senderName = clean(sender?.textContent, 300);
  const parts = textParts(row);

  // Attached files show as chips under the preview, with the file name as the title.
  const attachments = [...row.querySelectorAll('div[title]')]
    .map((chip) => clean(chip.getAttribute('title'), 300))
    .filter((title) => FILE.test(title) && title !== senderName && !title.includes('@'))
    .slice(0, MAX_ATTACHMENTS);

  return {
    threadId,
    lastMessageId: row.id.slice(0, 100),
    senderName,
    senderEmail: clean(sender?.getAttribute('title'), 320).toLowerCase(),
    subject: clean(parts[0]?.textContent, MAX_SUBJECT),
    snippet: parts.length > 1 ? clean(parts.at(-1)?.textContent, MAX_SNIPPET) : '',
    attachments,
    unread: UNREAD.test(row.getAttribute('aria-label') ?? ''),
  };
}

export function readRows(root: ParentNode): InboxRow[] {
  const rows: InboxRow[] = [];
  for (const element of root.querySelectorAll(ROW)) {
    const row = readRow(element);
    if (row) rows.push(row);
  }
  return rows;
}

export function findRows(threadId: string): Element[] {
  return [...document.querySelectorAll(ROW)].filter(
    (row) => row.getAttribute('data-convid') === threadId,
  );
}

// The badge goes in front of the subject.
export function subjectCell(row: Element): Element | null {
  return textParts(row)[0]?.parentElement ?? null;
}

// In these folders the name in the list is the recipient, not the sender.
export function isOwnMailView(): boolean {
  return /\/(sentitems|drafts|outbox|scheduled)(\/|$)/i.test(location.pathname);
}

// The address is on the mailbox in the folder list. The page title is "Folder - Name - Outlook".
export function readAccount(): Account {
  const mailbox = document.querySelector(MAILBOX);
  const label = `${mailbox?.getAttribute('title') ?? ''} ${mailbox?.getAttribute('aria-label') ?? ''}`;
  const email = label.match(/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/)?.[0] ?? '';
  // Outlook puts a direction mark after some of the dashes.
  const parts = document.title.split(/\s-[\u200e\u200f]*\s/);
  const name = parts.length >= 3 ? (parts[parts.length - 2] ?? '') : '';
  return {
    name: clean(name.replace(/[\u200e\u200f\u202a-\u202e]/g, ''), 200),
    email: clean(email, 320).toLowerCase(),
  };
}
