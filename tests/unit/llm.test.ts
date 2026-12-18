import { describe, expect, it } from 'vitest';
import { buildPayload, type PayloadInput } from '../../src/core/llm/payload.ts';
import { readAnswer } from '../../src/core/llm/validate.ts';
import { finalScore, type MessageCheck } from '../../src/core/rules.ts';
import type { LlmAnswer, OpenMessage } from '../../src/core/types.ts';

const message: OpenMessage = {
  threadId: 't1',
  messageId: 'm1',
  senderName: 'Bank Leumi',
  senderEmail: 'service@mail.leumi-secure.xyz',
  subject: 'Your account will be suspended, Itamar',
  body:
    'Dear Itamar Kenan,\nPlease verify your ID 000000018 and card 4580 1234 5678 9015 at ' +
    'https://leumi-secure.xyz/login?user=itamar or call 050-1234567.',
  hiddenText: 'secret preview',
  links: [{ text: 'www.leumi.co.il', href: 'https://login.leumi-secure.xyz/a?b=c' }],
  attachments: ['statement.pdf.exe'],
  headerText: '',
  notice: '',
};

const input: PayloadInput = {
  message,
  account: { name: 'Itamar Kenan', email: 'itamar.kenan@example.com' },
  lang: 'he',
  known: false,
  reasons: [{ id: 'brand-name', detail: 'Bank Leumi' }],
  ages: { 'leumi-secure.xyz': 3 },
};

describe('buildPayload', () => {
  it('sends only cleaned text and domains', () => {
    const payload = buildPayload(input);
    if ('blocked' in payload) throw new Error(payload.blocked);
    const sent = JSON.parse(payload.text);

    expect(payload.text).not.toMatch(/itamar|kenan|000000018|4580|050|https?:|@/i);
    expect(payload.text).not.toContain('secret preview');
    expect(sent.sender).toEqual({
      display_name: 'Bank Leumi',
      domain: 'leumi-secure.xyz',
      is_free_mail: false,
      relationship: 'new',
    });
    expect(sent.subject).toBe('Your account will be suspended, [RECIPIENT_NAME]');
    expect(sent.links).toEqual([
      {
        n: 1,
        text: '[URL:leumi.co.il]',
        domain: 'leumi-secure.xyz',
        flags: ['text_target_mismatch', 'new_domain'],
      },
    ]);
    expect(sent.attachments).toEqual([{ extension: 'exe', double_extension: true }]);
    expect(sent.rule_findings[0].id).toBe('brand-name');
    expect(sent.rule_findings[0].note).not.toContain('Leumi');
    expect(sent.context.has_hidden_text).toBe(true);
    expect(payload.counts).toMatchObject({ RECIPIENT_NAME: 2, ID_NUMBER: 1, CARD: 1, PHONE: 1 });
  });

  it('refuses to send when something slipped through the cleaning', () => {
    // The sender's domain is sent as it is, so a long number in it is caught by the last check.
    const odd = { ...message, senderEmail: 'pay@12345678.example' };
    expect(buildPayload({ ...input, message: odd })).toEqual({ blocked: 'long-number' });
  });
});

function response(answer: object, finishReason = 'STOP') {
  return { candidates: [{ finishReason, content: { parts: [{ text: JSON.stringify(answer) }] } }] };
}

const goodAnswer = {
  risk_score: 92,
  confidence: 'high',
  tactics: ['urgency_pressure', 'none', 'made_up'],
  claimed_identity: 'Bank Leumi',
  identity_consistent: 'no',
  evidence: [
    { quote: 'will be suspended', reason: 'Threat.' },
    { quote: 'this sentence is not in the message', reason: 'Invented.' },
  ],
  explanation: 'Looks like a fake bank message, see https://evil.example or write to a@b.co',
  injection_suspected: false,
};
const sent = { subject: 'Your account will be suspended', body: 'Please verify.' };

describe('readAnswer', () => {
  it('keeps a valid answer and cleans it up', () => {
    const { status, answer } = readAnswer(response(goodAnswer), sent);
    expect(status).toBe('used');
    expect(answer?.riskScore).toBe(92);
    expect(answer?.tactics).toEqual(['urgency_pressure']);
    expect(answer?.evidence).toEqual([{ quote: 'will be suspended', reason: 'Threat.' }]);
    expect(answer?.explanation).not.toMatch(/https?:|@/);
  });

  it('rejects answers that are not in the expected shape', () => {
    expect(readAnswer({}, sent).status).toBe('failed_invalid');
    expect(readAnswer(response({ risk_score: 'high' }), sent).status).toBe('failed_invalid');
    expect(
      readAnswer({ candidates: [{ content: { parts: [{ text: 'not json' }] } }] }, sent).status,
    ).toBe('failed_invalid');
  });

  it('reports blocked prompts and answers', () => {
    expect(readAnswer({ promptFeedback: { blockReason: 'SAFETY' } }, sent).status).toBe(
      'failed_blocked',
    );
    expect(readAnswer(response(goodAnswer, 'SAFETY'), sent).status).toBe('failed_blocked');
    expect(readAnswer(response(goodAnswer, 'MAX_TOKENS'), sent).status).toBe('failed_invalid');
  });
});

describe('finalScore', () => {
  const check = (ruleScore: number, floor = 0): MessageCheck => ({
    threadId: 't',
    score: Math.max(ruleScore, floor),
    level: 'none',
    reasons: [],
    ruleScore,
    floor,
  });
  const answer = (riskScore: number, changes: Partial<LlmAnswer> = {}): LlmAnswer => ({
    riskScore,
    confidence: 'medium',
    tactics: [],
    identityConsistent: 'unclear',
    explanation: '',
    evidence: [],
    injectionSuspected: false,
    ...changes,
  });

  it('uses the rules alone without an answer', () => {
    expect(finalScore(check(42), null)).toBe(42);
    expect(finalScore(check(20, 70), null)).toBe(70);
  });

  it('lets the model lower weak findings', () => {
    expect(finalScore(check(42), answer(5))).toBe(20);
  });

  it('never goes below the floor', () => {
    expect(finalScore(check(50, 50), answer(0))).toBe(50);
    expect(finalScore(check(0), answer(85, { confidence: 'high' }))).toBe(70);
    expect(finalScore(check(0), answer(10, { injectionSuspected: true }))).toBe(40);
  });
});
