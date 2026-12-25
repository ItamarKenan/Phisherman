import type { OpenMessage } from '../core/types.ts';
import { clean } from './gmail.ts';
import { readLinks, readText } from './gmailMessage.ts';
import { isOwnMailView } from './outlook.ts';

// Outlook on the web, checked on 2026-12-30. These ids are built by Outlook itself:
// CONV_<end of the conversation id>_SUBJECT and MSG_<message id>_FROM.
const SUBJECT = '[id^="CONV_"][id$="_SUBJECT"]';
const FROM = '[id^="MSG_"][id$="_FROM"]';
const BODY = '[id^="UniqueMessageBody"]';
const ATTACHMENT = '[role="listbox"] [role="option"]';
const SELECTED_ROW = '[role="option"][data-convid][aria-selected="true"]';
const ROW_SENDER = 'span[title*="@"]';

const MAX_BODY = 20000;
const MAX_HIDDEN = 2000;

// The message that a sender line belongs to: the closest element that also holds a body.
// A collapsed message has no body of its own, so for it we reach a box with other messages.
function messageOf(from: Element): Element | null {
  let element = from.parentElement;
  while (element && !element.querySelector(BODY)) element = element.parentElement;
  if (!element || element.querySelectorAll(FROM).length !== 1) return null;
  return element;
}

// Outlook shows the newest message first and expands it, so the first expanded one is read.
function findOpenMessage(): { from: Element; message: Element } | null {
  if (isOwnMailView()) return null;
  for (const from of document.querySelectorAll(FROM)) {
    const message = messageOf(from);
    if (message) return { from, message };
  }
  return null;
}

function messageIdOf(from: Element): string {
  return from.id.slice('MSG_'.length, -'_FROM'.length);
}

// The conversation id is in the address (…/id/<id>), the same id the list rows carry.
function threadId(): string | null {
  const fromUrl = location.pathname.match(/\/id\/([^/?#]+)/)?.[1];
  if (fromUrl) return decodeURIComponent(fromUrl);
  return document.querySelector(SELECTED_ROW)?.getAttribute('data-convid') ?? null;
}

// Work accounts wrap links in Microsoft's Safe Links. The real address is in the url parameter.
export function realHref(href: string): string {
  try {
    const url = new URL(href);
    if (url.hostname.endsWith('.safelinks.protection.outlook.com')) {
      return url.searchParams.get('url') ?? href;
    }
  } catch {
    // Not a full address; readLinks skips it anyway.
  }
  return href;
}

// The label is "<file name> <size>", for example "invoice.pdf size 12 KB".
function fileName(label: string): string {
  return label.match(/^(.*\.[a-z0-9]*[a-z][a-z0-9]*)\s/i)?.[1] ?? '';
}

export function openMessageId(): string | null {
  const found = findOpenMessage();
  return found ? messageIdOf(found.from) : null;
}

export function readOpenMessage(): OpenMessage | null {
  const found = findOpenMessage();
  const thread = threadId();
  if (!found || !thread) return null;
  const { from, message } = found;

  const body = message.querySelector(BODY);
  if (!body || !body.hasChildNodes()) return null;

  // "Name<address>". For some senders Outlook shows only the name, and then the address is
  // taken from the conversation's row in the list, which always has it.
  const fromText = clean(from.textContent, 500);
  const sender = fromText.match(/^(.*?)\s*<([^<>\s]+@[^<>\s]+)>/);
  const row = [...document.querySelectorAll('[role="option"][data-convid]')].find(
    (el) => el.getAttribute('data-convid') === thread,
  );
  const senderEmail = sender?.[2] ?? row?.querySelector(ROW_SENDER)?.getAttribute('title');
  const subject = document.querySelector(SUBJECT);
  const text = readText(body);

  // Outlook's notes above the body (a warning, an offer to translate) are live regions.
  const notice = [...message.querySelectorAll('[aria-live]')]
    .filter((el) => el !== body && !body.contains(el))
    .map((el) => el.textContent)
    .join(' ');

  return {
    threadId: thread,
    messageId: messageIdOf(from),
    senderName: clean(sender?.[1] ?? fromText, 300),
    senderEmail: clean(senderEmail, 320).toLowerCase(),
    subject: clean(subject?.getAttribute('title') ?? subject?.textContent, 1000),
    body: text.visible.slice(0, MAX_BODY),
    hiddenText: text.hidden.slice(0, MAX_HIDDEN),
    links: readLinks(body, realHref),
    attachments: [...message.querySelectorAll(ATTACHMENT)]
      .map((option) => clean(fileName(option.getAttribute('aria-label') ?? ''), 300))
      .filter((name) => name !== '')
      .slice(0, 20),
    headerText: fromText,
    notice: clean(notice, 500),
  };
}

// The panel goes just above the body.
export function panelPlace(messageId: string): Element | null {
  const from = [...document.querySelectorAll(FROM)].find((el) => messageIdOf(el) === messageId);
  const message = from ? messageOf(from) : null;
  return message?.querySelector(BODY) ?? null;
}
