// One row of the inbox list, as read from the page before the message is opened.
export interface InboxRow {
  threadId: string;
  lastMessageId: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  snippet: string;
  attachments: string[];
  unread: boolean;
}

export interface Link {
  text: string;
  href: string;
}

// The message the user has open, as read from the page.
export interface OpenMessage {
  threadId: string;
  messageId: string;
  senderName: string;
  senderEmail: string;
  subject: string;
  body: string; // the text the reader can see
  hiddenText: string; // text in the message that is not shown on screen
  links: Link[];
  attachments: string[];
  headerText: string; // the sender line as Gmail shows it, for example "... via mailer.com"
  notice: string; // a warning Gmail shows above the message, if any
}

export const REASON_IDS = [
  'brand-name',
  'org-free-mail',
  'lookalike',
  'foreign-letters',
  'risky-tld',
  'random-address',
  'known-name-new-address',
  'pressure',
  'brand-mention',
  'exclamations',
  'fake-reply',
  'double-extension',
  'dangerous-file',
  'macro-file',
  // Only on the open message:
  'link-mismatch',
  'link-lookalike',
  'link-ip',
  'link-userinfo',
  'link-risky-tld',
  'new-domain',
  'hidden-text',
  'hidden-instructions',
  'provider-warning',
  'unverified-sender',
  'sent-via',
] as const;

export type ReasonId = (typeof REASON_IDS)[number];

export interface Reason {
  id: ReasonId;
  detail?: string | undefined;
}

export type Level = 'none' | 'suspicious' | 'danger';

export interface ScanResult {
  threadId: string;
  score: number;
  level: Level;
  reasons: Reason[];
}
