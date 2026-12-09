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
