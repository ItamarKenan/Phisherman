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
  'blocked-sender',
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

// The user's own account, so their name and address can be removed before anything is sent.
export interface Account {
  name: string;
  email: string;
}

export const LLM_STATUSES = [
  'used',
  'cached',
  'skipped_known_clean',
  'skipped_local_only',
  'skipped_no_consent',
  'skipped_budget',
  'skipped_empty',
  'failed_guard',
  'failed_network',
  'failed_quota',
  'failed_auth',
  'failed_blocked',
  'failed_invalid',
] as const;

export type LlmStatus = (typeof LLM_STATUSES)[number];

// What the language model said about the wording, after we checked its answer.
export interface LlmAnswer {
  riskScore: number;
  confidence: 'low' | 'medium' | 'high';
  tactics: string[];
  identityConsistent: 'yes' | 'no' | 'unclear';
  explanation: string;
  evidence: { quote: string; reason: string }[];
  injectionSuspected: boolean;
}

// The full result for an opened message.
export type Trust = 'trusted' | 'blocked';
export type UserLabel = 'safe' | 'phishing';

export interface Analysis {
  threadId: string;
  messageId: string;
  accountId: string;
  senderEmail: string;
  trust: Trust | null;
  userLabel: UserLabel | null;
  samePerson: boolean; // the user said the sender is the contact with the same name
  ruleScore: number;
  modelScore: number | null;
  score: number;
  level: Level;
  reasons: Reason[];
  llmStatus: LlmStatus;
  llm: LlmAnswer | null;
  redaction: Record<string, number>;
  analyzedAt: number;
}

// What the dashboard keeps about an opened message. Nothing from the message text itself.
export interface StatRecord {
  messageId: string;
  threadId: string;
  provider: 'gmail' | 'outlook';
  senderDomain: string;
  rowScore: number | null; // the score the row had in the list before it was opened
  ruleScore: number;
  modelScore: number | null;
  score: number;
  level: Level;
  complete: boolean; // false when the wording should have been analysed but was not
  reasons: ReasonId[];
  brands: string[];
  tactics: string[];
  llmStatus: LlmStatus;
  redaction: Record<string, number>;
  userLabel: UserLabel | null;
  ms: number;
  analyzedAt: number;
}

// A row seen in the inbox list.
export interface RowSeen {
  at: number;
  score: number;
}

export interface AccountInfo {
  provider: 'gmail' | 'outlook';
  masked: string;
  firstSeen: number;
}
