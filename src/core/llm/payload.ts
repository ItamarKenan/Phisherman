// Builds the text that is sent to the language model. Everything in it went through redact(),
// and the finished text is checked once more before it may leave the computer.

import { domainOf, isUnder, mainDomain } from '../domains.ts';
import { FREE_MAIL } from '../lists.ts';
import { checkPayload, redact, truncate, type Counts, type RedactedText } from '../redact.ts';
import { domainInText, hostOf } from '../rules.ts';
import type { Account, OpenMessage, Reason } from '../types.ts';
import { FINDING_NOTES } from './prompt.ts';

const MAX_LINKS = 15;
const MAX_ATTACHMENTS = 10;

export interface PayloadInput {
  message: OpenMessage;
  account: Account;
  lang: 'he' | 'en';
  known: boolean; // we already saw this sender in another conversation
  reasons: Reason[];
  ages: Record<string, number | null>;
}

export interface Payload {
  text: string;
  subject: RedactedText; // kept to check the model's quotes against what it was shown
  body: RedactedText;
  counts: Counts;
}

function cut(text: RedactedText, max: number): RedactedText {
  if (text.length <= max) return text;
  // Never leave half a tag at the end.
  const short = text.slice(0, max);
  const open = short.lastIndexOf('[');
  return (open > short.lastIndexOf(']') ? short.slice(0, open) : short).trim() as RedactedText;
}

function extensionOf(file: string): { extension: string; double_extension: boolean } {
  const parts = file.toLowerCase().split('.');
  const extension = parts.length > 1 ? parts[parts.length - 1]!.slice(0, 10) : '';
  return { extension, double_extension: parts.length > 2 || file.includes('\u202e') };
}

// Returns the payload, or the kind of problem the last check found.
export function buildPayload(input: PayloadInput): Payload | { blocked: string } {
  const { message, account, ages } = input;
  const counts: Counts = {};
  const clean = (text: string) => redact(text, account, counts);

  const fullBody = clean(message.body);
  const body = truncate(fullBody);
  const subject = cut(clean(message.subject), 200);
  const senderDomain = domainOf(message.senderEmail);

  const links = message.links.slice(0, MAX_LINKS).map((link, i) => {
    const host = hostOf(link.href);
    const domain = host ? mainDomain(host) : '';
    const shown = domainInText(link.text);
    const flags: string[] = [];
    if (shown && mainDomain(shown) !== domain) flags.push('text_target_mismatch');
    const days = ages[domain];
    if (days !== undefined && days !== null && days < 30) flags.push('new_domain');
    return { n: i + 1, text: cut(clean(link.text), 80), domain, flags };
  });

  const payload = {
    v: 1,
    ui_language: input.lang,
    sender: {
      display_name: cut(clean(message.senderName), 80),
      domain: mainDomain(senderDomain),
      is_free_mail: FREE_MAIL.some((domain) => isUnder(senderDomain, domain)),
      relationship: input.known ? 'known' : 'new',
    },
    subject,
    body,
    body_truncated: body.length < fullBody.length,
    links,
    attachments: message.attachments.slice(0, MAX_ATTACHMENTS).map(extensionOf),
    rule_findings: input.reasons.map((reason) => ({
      id: reason.id,
      note: FINDING_NOTES[reason.id],
    })),
    context: {
      reply_or_forward_subject: /^\s*(re|fwd?|fw|תשובה|השב|הועבר|העברה)\s*:/i.test(message.subject),
      has_hidden_text: message.hiddenText !== '',
      visible_text_length: message.body.length,
    },
  };

  const text = JSON.stringify(payload);
  const problem = checkPayload(text, account);
  if (problem) return { blocked: problem };
  return { text, subject, body, counts };
}
