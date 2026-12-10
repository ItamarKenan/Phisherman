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
