import { describe, expect, it } from 'vitest';
import { dayOf, maskEmail, recordOf, summarize, verdictOf } from '../../src/core/stats.ts';
import type { Analysis, StatRecord } from '../../src/core/types.ts';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date(2026, 11, 20, 12).getTime();

function record(changes: Partial<StatRecord> = {}): StatRecord {
  return {
    messageId: 'm' + Math.random(),
    threadId: 't1',
    provider: 'gmail',
    senderDomain: 'example.com',
    rowScore: null,
    ruleScore: 0,
    modelScore: 5,
    score: 5,
    level: 'none',
    complete: true,
    reasons: [],
    brands: [],
    tactics: [],
    llmStatus: 'used',
    redaction: {},
    userLabel: null,
    ms: 1000,
    analyzedAt: now - DAY,
    ...changes,
  };
}

const records = [
  record(),
  record({ complete: false, llmStatus: 'failed_network', ms: 3000 }),
  record({
    level: 'suspicious',
    score: 55,
    rowScore: 45,
    reasons: ['pressure'],
    analyzedAt: now - 2 * DAY,
  }),
  record({
    level: 'danger',
    score: 90,
    rowScore: 10,
    senderDomain: 'paypa1.com',
    reasons: ['brand-name', 'pressure'],
    brands: ['PayPal'],
    tactics: ['urgency_pressure'],
    redaction: { EMAIL: 1, PHONE: 2, URL: 4 },
    userLabel: 'phishing',
  }),
  record({ rowScore: 60, userLabel: 'safe' }),
  record({ analyzedAt: now - 40 * DAY }), // outside a 30 day range
];

const rows = {
  a: { at: now - DAY, score: 0 },
  b: { at: now - DAY, score: 45 },
  c: { at: now - 3 * DAY, score: 80 },
  d: { at: now - 60 * DAY, score: 90 },
};

describe('summarize', () => {
  const stats = summarize(rows, records, now - 30 * DAY, now);

  it('counts the cards for the range', () => {
    expect(stats.scanned).toBe(3);
    expect(stats.flaggedInList).toBe(2);
    expect(stats.opened).toBe(5);
    expect(stats.phishing).toBe(1);
    expect(stats.suspicious).toBe(1);
    expect(stats.protectedDetails).toBe(3);
  });

  it('has a timeline that adds up to the cards', () => {
    const total = (key: 'safe' | 'suspicious' | 'phishing' | 'incomplete') =>
      stats.days.reduce((sum, day) => sum + day[key], 0);
    expect(total('safe') + total('suspicious') + total('phishing') + total('incomplete')).toBe(
      stats.opened,
    );
    expect(total('phishing')).toBe(stats.phishing);
    expect(total('suspicious')).toBe(stats.suspicious);
    expect(total('incomplete')).toBe(1);
    expect(stats.days.at(-1)?.day).toBe(dayOf(now));
  });

  it('compares the list scan with the full check', () => {
    expect(stats.warnedAlreadyInList).toBe(1);
    expect(stats.warnedOnlyWhenOpened).toBe(1);
    expect(stats.listConfirmed).toBe(1);
    expect(stats.listCleared).toBe(1);
  });

  it('lists brands, signals, domains and corrections', () => {
    expect(stats.brands).toEqual([['PayPal', 1]]);
    expect(stats.signals[0]).toEqual(['pressure', 2]);
    expect(stats.domains).toEqual([
      { domain: 'paypa1.com', count: 1, highest: 90 },
      { domain: 'example.com', count: 4, highest: 55 },
    ]);
    expect(stats.markedSafe).toBe(1);
    expect(stats.markedPhishing).toBe(1);
    expect(stats.averageMs).toBe(1400);
    expect(stats.slowMs).toBe(3000);
    expect(stats.recent[0]?.analyzedAt).toBeGreaterThanOrEqual(stats.recent[4]!.analyzedAt);
  });
});

describe('records', () => {
  it('keeps no text from the message', () => {
    const analysis: Analysis = {
      threadId: 't1',
      messageId: 'm1',
      accountId: 'abc',
      senderEmail: 'billing@mail.paypa1.com',
      trust: null,
      userLabel: null,
      samePerson: false,
      ruleScore: 60,
      modelScore: 90,
      score: 78,
      level: 'danger',
      reasons: [
        { id: 'brand-name', detail: 'PayPal' },
        { id: 'double-extension', detail: 'invoice.pdf.exe' },
      ],
      llmStatus: 'used',
      llm: {
        riskScore: 90,
        confidence: 'high',
        tactics: ['urgency_pressure', 'none'],
        identityConsistent: 'no',
        explanation: 'Pretends to be PayPal.',
        evidence: [{ quote: 'Your account is limited', reason: 'Pressure.' }],
        injectionSuspected: false,
      },
      redaction: { EMAIL: 1 },
      analyzedAt: now,
    };
    const saved = recordOf(analysis, 'gmail', 30, 1200);
    expect(saved.senderDomain).toBe('paypa1.com');
    expect(saved.brands).toEqual(['PayPal']);
    expect(saved.tactics).toEqual(['urgency_pressure']);
    expect(saved.reasons).toEqual(['brand-name', 'double-extension']);
    expect(JSON.stringify(saved)).not.toMatch(/invoice|limited|Pretends|billing/);
    expect(verdictOf(saved)).toBe('phishing');
  });

  it('masks the account address', () => {
    expect(maskEmail('dana.cohen@gmail.com')).toBe('da•••@gmail.com');
  });
});
