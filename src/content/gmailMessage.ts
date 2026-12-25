import type { Link, OpenMessage } from '../core/types.ts';
import { HIDDEN, clean, isOwnMailView } from './gmail.ts';

// Gmail class names for an open message, checked on 2026-12-20.
const SUBJECT = 'h2.hP';
const MESSAGE = 'div.adn.ads'; // an expanded message; a conversation can have several
const SENDER = 'span.gD';
const HEADER = '.gE';
const BODY = 'div.a3s';
const ATTACHMENT = '.aQH span.aV3';
const PARTS = 'div.gs'; // header, notices, body and attachments
const ATTACHMENTS_BOX = '.aQH';

const MAX_BODY = 20000;
const MAX_HIDDEN = 2000;
const MAX_LINKS = 200;

const BLOCK_TAGS = ['P', 'DIV', 'BR', 'TR', 'LI', 'TABLE', 'BLOCKQUOTE', 'H1', 'H2', 'H3', 'H4'];

// display: none and opacity: 0 hide everything inside the element.
function hidesChildren(element: Element): boolean {
  const style = getComputedStyle(element);
  return style.display === 'none' || style.opacity === '0';
}

// Visibility and font size can be set back by an inner element, so they are checked on the
// element that holds the text. Many newsletters put font-size: 0 on a table cell and set the
// real size inside it.
function hidesText(element: Element): boolean {
  const style = getComputedStyle(element);
  return style.visibility === 'hidden' || parseFloat(style.fontSize) <= 1;
}

// Splits the body into the text a reader sees and the text that is hidden from them.
export function readText(root: Element): { visible: string; hidden: string } {
  let visible = '';
  let hidden = '';

  const walk = (node: Node, insideHidden: boolean) => {
    if (node.nodeType === Node.TEXT_NODE) {
      // Line breaks in the HTML source are just spaces on screen.
      const text = (node.textContent ?? '').replace(/\s+/g, ' ');
      const parent = node.parentElement;
      if (insideHidden || (parent && hidesText(parent))) hidden += text;
      else visible += text;
      return;
    }
    if (!(node instanceof Element) || node.matches('style, script')) return;

    const hide = insideHidden || hidesChildren(node);
    const block = BLOCK_TAGS.includes(node.tagName);
    if (block) {
      visible += '\n';
      hidden += '\n';
    }
    for (const child of node.childNodes) walk(child, hide);
    if (block) {
      visible += '\n';
      hidden += '\n';
    }
  };
  walk(root, false);

  const tidy = (text: string) =>
    text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '')
      .join('\n');

  return { visible: tidy(visible), hidden: tidy(hidden) };
}

// realHref lets Outlook undo its own link wrapping.
export function readLinks(body: Element, realHref = (href: string) => href): Link[] {
  const links: Link[] = [];
  for (const a of body.querySelectorAll('a[href]')) {
    const href = realHref(a.getAttribute('href') ?? '');
    if (!/^https?:\/\//i.test(href)) continue; // mailto:, tel: and page anchors are not web links
    links.push({ text: clean(a.textContent, 500), href: href.slice(0, 2000) });
    if (links.length === MAX_LINKS) break;
  }
  return links;
}

// Text Gmail shows between the sender line and the body. Empty unless Gmail warns about the message.
function readNotice(message: Element): string {
  const parts = message.querySelector(PARTS);
  if (!parts) return '';
  const notices = [...parts.children].filter(
    (part) =>
      !part.querySelector(SENDER) &&
      !part.querySelector(BODY) &&
      !part.matches(ATTACHMENTS_BOX) &&
      !part.querySelector(ATTACHMENTS_BOX) &&
      !part.hasAttribute('data-phisherman-panel'),
  );
  return clean(notices.map((part) => part.textContent).join(' '), 500);
}

function findOpenMessage(): { subject: Element; message: Element } | null {
  if (isOwnMailView()) return null;

  const subject = [...document.querySelectorAll(SUBJECT)].find((el) => !el.closest(HIDDEN));
  // The last expanded message is the newest one, the one the user is reading.
  const message = [...document.querySelectorAll(MESSAGE)].filter((el) => !el.closest(HIDDEN)).pop();
  if (!subject || !message) return null;
  return { subject, message };
}

export function openMessageId(): string | null {
  return findOpenMessage()?.message.getAttribute('data-legacy-message-id') ?? null;
}

export function readOpenMessage(): OpenMessage | null {
  const found = findOpenMessage();
  if (!found) return null;
  const { subject, message } = found;

  const threadId = subject.getAttribute('data-legacy-thread-id');
  const messageId = message.getAttribute('data-legacy-message-id');
  const body = message.querySelector(BODY);
  // Gmail can add the message before its body is filled in. We try again on the next change.
  if (!threadId || !messageId || !body || !body.hasChildNodes()) return null;

  const sender = message.querySelector(SENDER);
  const text = readText(body);

  return {
    threadId,
    messageId,
    senderName: clean(sender?.getAttribute('name'), 300),
    senderEmail: clean(sender?.getAttribute('email'), 320).toLowerCase(),
    subject: clean(subject.textContent, 1000),
    body: text.visible.slice(0, MAX_BODY),
    hiddenText: text.hidden.slice(0, MAX_HIDDEN),
    links: readLinks(body),
    attachments: [...message.querySelectorAll(ATTACHMENT)]
      .map((el) => clean(el.textContent, 300))
      .filter((name) => name !== '')
      .slice(0, 20),
    headerText: clean(message.querySelector(HEADER)?.textContent, 500),
    notice: readNotice(message),
  };
}

// Where the panel goes for a message: just above its body.
export function panelPlace(messageId: string): Element | null {
  const message = [...document.querySelectorAll(MESSAGE)].find(
    (el) => el.getAttribute('data-legacy-message-id') === messageId && !el.closest(HIDDEN),
  );
  const body = message?.querySelector(BODY);
  return body?.closest('.ii') ?? body ?? null;
}
