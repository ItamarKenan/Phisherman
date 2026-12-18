// Checks the model's answer before anything from it is used or shown.
// The answer is treated like any other untrusted input.

import { z } from 'zod';
import type { LlmAnswer, LlmStatus } from '../types.ts';
import { TACTICS } from './prompt.ts';

const answerSchema = z.object({
  risk_score: z.number(),
  confidence: z.enum(['low', 'medium', 'high']),
  tactics: z.array(z.string()),
  claimed_identity: z.string(),
  identity_consistent: z.enum(['yes', 'no', 'unclear']),
  evidence: z.array(z.object({ quote: z.string(), reason: z.string() })),
  explanation: z.string(),
  injection_suspected: z.boolean(),
});

const responseSchema = z.object({
  promptFeedback: z.object({ blockReason: z.string().optional() }).optional(),
  candidates: z
    .array(
      z.object({
        finishReason: z.string().optional(),
        content: z.object({ parts: z.array(z.object({ text: z.string().optional() })) }).optional(),
      }),
    )
    .optional(),
});

const SAFETY_STOPS = ['SAFETY', 'PROHIBITED_CONTENT', 'SPII', 'BLOCKLIST', 'IMAGE_SAFETY'];

function squash(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

// Plain short text only: no control characters, no links, no addresses.
function tidy(text: string, max: number): string {
  return squash(
    text
      // eslint-disable-next-line no-control-regex
      .replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, ' ')
      .replace(/\b(?:https?:\/\/|www\.)\S+/gi, '')
      .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g, ''),
  ).slice(0, max);
}

export type Outcome = { status: LlmStatus; answer: LlmAnswer | null };

// sent: the subject and body the model was shown, to check its quotes against.
export function readAnswer(response: unknown, sent: { subject: string; body: string }): Outcome {
  const failed = (status: LlmStatus): Outcome => ({ status, answer: null });

  const parsed = responseSchema.safeParse(response);
  if (!parsed.success) return failed('failed_invalid');
  const { promptFeedback, candidates } = parsed.data;

  const candidate = candidates?.[0];
  if (!candidate) return failed(promptFeedback?.blockReason ? 'failed_blocked' : 'failed_invalid');
  if (candidate.finishReason && candidate.finishReason !== 'STOP') {
    return failed(
      SAFETY_STOPS.includes(candidate.finishReason) ? 'failed_blocked' : 'failed_invalid',
    );
  }

  let raw: unknown;
  try {
    raw = JSON.parse(candidate.content?.parts[0]?.text ?? '');
  } catch {
    return failed('failed_invalid');
  }
  const answer = answerSchema.safeParse(raw);
  if (!answer.success) return failed('failed_invalid');
  const a = answer.data;

  let tactics = a.tactics.filter((t) => (TACTICS as readonly string[]).includes(t)).slice(0, 5);
  if (tactics.length > 1) tactics = tactics.filter((t) => t !== 'none');

  // A quote counts only if the model really copied it from what it was shown.
  const shown = squash(sent.subject) + '\n' + squash(sent.body);
  const evidence = a.evidence
    .map((e) => ({ quote: squash(e.quote), reason: tidy(e.reason, 160) }))
    .filter((e) => e.quote.length >= 8 && e.quote.length <= 160 && shown.includes(e.quote))
    .slice(0, 3);

  return {
    status: 'used',
    answer: {
      riskScore: Math.min(Math.max(Math.round(a.risk_score), 0), 100),
      confidence: a.confidence,
      tactics,
      identityConsistent: a.identity_consistent,
      explanation: tidy(a.explanation, 300),
      evidence,
      injectionSuspected: a.injection_suspected,
    },
  };
}
