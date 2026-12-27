/**
 * Messages exchanged between a mail tab's content script and the service worker.
 * Every message is validated on receipt, in both directions.
 */

import { z } from 'zod';
import { LLM_STATUSES, REASON_IDS } from './types.ts';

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

const accountSchema = z.object({ name: z.string().max(200), email: z.string().max(320) });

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
  account: accountSchema,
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
  account: accountSchema,
});

// The user's own verdict on an opened message, from the panel. null takes it back.
export const reportSchema = z.object({
  type: z.literal('REPORT'),
  messageId: z.string().min(1).max(100),
  label: z.enum(['safe', 'phishing']).nullable(),
});

// Trust or block the sender of an opened message. null takes it back.
export const senderSchema = z.object({
  type: z.literal('SENDER'),
  messageId: z.string().min(1).max(100),
  trust: z.enum(['trusted', 'blocked']).nullable(),
});

// The sender is the same person as the known contact with the same name.
export const samePersonSchema = z.object({
  type: z.literal('SAME_PERSON'),
  messageId: z.string().min(1).max(100),
});

const reasonSchema = z.object({ id: z.enum(REASON_IDS), detail: z.string().max(300).optional() });

export const resultsSchema = z.object({
  type: z.literal('RESULTS'),
  results: z
    .array(
      z.object({
        threadId: z.string().min(1).max(100),
        score: z.number().int().min(0).max(100),
        level: z.enum(['none', 'suspicious', 'danger']),
        reasons: z.array(reasonSchema).max(30),
      }),
    )
    .max(100),
});

// The result for the opened message, for the panel above it. Sent twice: first from the rules
// alone (final: false), then again once the language model answered or was skipped.
export const analysisSchema = z.object({
  type: z.literal('ANALYSIS'),
  threadId: z.string().min(1).max(100),
  messageId: z.string().min(1).max(100),
  final: z.boolean(),
  score: z.number().int().min(0).max(100),
  level: z.enum(['none', 'suspicious', 'danger']),
  reasons: z.array(reasonSchema).max(30),
  status: z.enum(LLM_STATUSES).nullable(),
  ruleScore: z.number().int().min(0).max(100),
  modelScore: z.number().int().min(0).max(100).nullable(),
  explanation: z.string().max(300),
  evidence: z.array(z.object({ quote: z.string().max(160), reason: z.string().max(160) })).max(3),
  redaction: z.record(z.string().max(30), z.number().int().min(0)),
  userLabel: z.enum(['safe', 'phishing']).nullable(),
  trust: z.enum(['trusted', 'blocked']).nullable(),
  samePerson: z.boolean(),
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
  reportSchema,
  senderSchema,
  samePersonSchema,
]);

/** Messages the service worker may send to a mail tab. */
export const workerMessageSchema = z.discriminatedUnion('type', [
  helloAckSchema,
  resultsSchema,
  analysisSchema,
]);

export type Hello = z.infer<typeof helloSchema>;
export type Rows = z.infer<typeof rowsSchema>;
export type Results = z.infer<typeof resultsSchema>;
export type HelloAck = z.infer<typeof helloAckSchema>;
export type AnalysisMessage = z.infer<typeof analysisSchema>;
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
