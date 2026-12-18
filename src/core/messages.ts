/**
 * Messages exchanged between a mail tab's content script and the service worker.
 * Every message is validated on receipt, in both directions.
 */

import { z } from 'zod';
import { REASON_IDS } from './types.ts';

// Extension pages and content scripts forbid `eval`. This stops zod from probing for it.
z.config({ jitless: true });

/** Name of the long-lived port a mail tab opens to the service worker. */
export const MAIL_PORT = 'pm-mail';

/** Bumped whenever a message shape changes incompatibly. */
export const PROTOCOL_VERSION = 1;

const providerSchema = z.enum(['gmail', 'outlook']);

export const helloSchema = z.object({
  type: z.literal('HELLO'),
  protocol: z.number().int().positive(),
  provider: providerSchema,
  pageLang: z.string().max(35),
});

export const inboxRowSchema = z.object({
  threadId: z.string().min(1).max(100),
  lastMessageId: z.string().max(100),
  senderName: z.string().max(300),
  senderEmail: z.string().max(320),
  subject: z.string().max(1000),
  snippet: z.string().max(500),
  attachments: z.array(z.string().max(300)).max(20),
  unread: z.boolean(),
});

export const rowsSchema = z.object({
  type: z.literal('ROWS'),
  rows: z.array(inboxRowSchema).max(100),
});

export const openMessageSchema = z.object({
  threadId: z.string().min(1).max(100),
  messageId: z.string().min(1).max(100),
  senderName: z.string().max(300),
  senderEmail: z.string().max(320),
  subject: z.string().max(1000),
  body: z.string().max(20000),
  hiddenText: z.string().max(2000),
  links: z.array(z.object({ text: z.string().max(500), href: z.string().max(2000) })).max(200),
  attachments: z.array(z.string().max(300)).max(20),
  headerText: z.string().max(500),
  notice: z.string().max(500),
});

export const messageSchema = z.object({
  type: z.literal('MESSAGE'),
  message: openMessageSchema,
  account: z.object({ name: z.string().max(200), email: z.string().max(320) }),
});

export const resultsSchema = z.object({
  type: z.literal('RESULTS'),
  results: z
    .array(
      z.object({
        threadId: z.string().min(1).max(100),
        score: z.number().int().min(0).max(100),
        level: z.enum(['none', 'suspicious', 'danger']),
        reasons: z
          .array(z.object({ id: z.enum(REASON_IDS), detail: z.string().max(300).optional() }))
          .max(20),
      }),
    )
    .max(100),
});

export const helloAckSchema = z.object({
  type: z.literal('HELLO_ACK'),
  protocol: z.number().int().positive(),
});

/** Messages a mail tab may send. */
export const mailTabMessageSchema = z.discriminatedUnion('type', [
  helloSchema,
  rowsSchema,
  messageSchema,
]);

/** Messages the service worker may send to a mail tab. */
export const workerMessageSchema = z.discriminatedUnion('type', [helloAckSchema, resultsSchema]);

export type Hello = z.infer<typeof helloSchema>;
export type Rows = z.infer<typeof rowsSchema>;
export type Results = z.infer<typeof resultsSchema>;
export type HelloAck = z.infer<typeof helloAckSchema>;
export type MailTabMessage = z.infer<typeof mailTabMessageSchema>;
export type WorkerMessage = z.infer<typeof workerMessageSchema>;

/** Returns the parsed message, or null when the input is not a valid mail-tab message. */
export function parseMailTabMessage(raw: unknown): MailTabMessage | null {
  const result = mailTabMessageSchema.safeParse(raw);
  return result.success ? result.data : null;
}

/** Returns the parsed message, or null when the input is not a valid service-worker message. */
export function parseWorkerMessage(raw: unknown): WorkerMessage | null {
  const result = workerMessageSchema.safeParse(raw);
  return result.success ? result.data : null;
}
