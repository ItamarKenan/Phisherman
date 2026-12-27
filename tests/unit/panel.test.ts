// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';
import type { AnalysisMessage } from '../../src/core/messages.ts';
import { buildPanel, showPanel, type PanelActions } from '../../src/content/panel.ts';

const none: PanelActions = { close() {}, report() {}, trust() {}, samePerson() {} };

function analysis(changes: Partial<AnalysisMessage> = {}): AnalysisMessage {
  return {
    type: 'ANALYSIS',
    threadId: 't1',
    messageId: 'm1',
    final: true,
    score: 10,
    level: 'none',
    reasons: [],
    status: 'used',
    ruleScore: 10,
    modelScore: 10,
    explanation: '',
    evidence: [],
    redaction: {},
    userLabel: null,
    trust: null,
    samePerson: false,
    ...changes,
  };
}

const text = (a: AnalysisMessage, lang: 'he' | 'en' = 'en') =>
  buildPanel(a, lang, none).textContent ?? '';

describe('buildPanel', () => {
  it('shows a phishing verdict with the explanation, reasons, quotes and advice', () => {
    const panel = buildPanel(
      analysis({
        score: 86,
        level: 'danger',
        explanation: 'Pretends to be a bank.',
        reasons: [{ id: 'link-mismatch', detail: 'leumi.co.il → evil.example' }],
        evidence: [{ quote: 'Your account will be suspended', reason: 'A deadline.' }],
      }),
      'en',
      none,
    );
    const content = panel.textContent ?? '';
    expect(content).toContain('Likely phishing · 86/100');
    expect(content).toContain('Pretends to be a bank.');
    expect(content).toContain('“Your account will be suspended” — A deadline.');
    expect(content).toContain('Do not click links');
    expect(panel.querySelector('bdi')?.textContent).toBe('leumi.co.il → evil.example');
    expect(panel.getAttribute('role')).toBe('status');
  });

  it('never shows "safe" before the final result', () => {
    const content = text(analysis({ final: false, status: null, modelScore: null }));
    expect(content).toContain('Checking this message');
    expect(content).not.toContain('No signs');
  });

  it('shows safe only when the wording was analysed', () => {
    expect(text(analysis())).toContain('No signs of phishing found · 10/100');
    expect(text(analysis({ status: 'skipped_known_clean' }))).toContain('Known sender');

    const local = text(analysis({ status: 'skipped_local_only', modelScore: null }));
    expect(local).toContain('Not fully analysed');
    expect(local).toContain('turned off in the settings');
    expect(local).not.toContain('No signs');
  });

  it('says when a warning was given without the wording analysis', () => {
    const content = text(
      analysis({ score: 55, level: 'suspicious', status: 'failed_network', modelScore: null }),
    );
    expect(content).toContain('Suspicious · 55/100');
    expect(content).toContain('the service did not answer');
  });

  it('is written right to left in Hebrew', () => {
    const panel = buildPanel(analysis(), 'he', none);
    expect(panel.dir).toBe('rtl');
    expect(panel.textContent).toContain('לא נמצאו סימני פישינג');
  });
});

describe('panel buttons', () => {
  const buttons = (a: AnalysisMessage) =>
    [...buildPanel(a, 'en', none).querySelectorAll('button')].map((b) => b.textContent);

  it('offers the opposite verdict, and blocking for phishing', () => {
    expect(buttons(analysis())).toEqual(['×', 'This is phishing']);
    expect(buttons(analysis({ level: 'suspicious', score: 50 }))).toEqual(['×', 'This is safe']);
    expect(buttons(analysis({ level: 'danger', score: 90 }))).toEqual([
      '×',
      'This is safe',
      'Block this sender',
    ]);
  });

  it("shows the user's own verdict with undo and trust", () => {
    const marked = analysis({ level: 'danger', score: 90, userLabel: 'safe' });
    expect(text(marked)).toContain('You marked this message as safe.');
    expect(text(marked)).not.toContain('Do not click');
    expect(buttons(marked)).toEqual(['×', 'Undo', 'Trust this sender']);
    expect(buttons({ ...marked, trust: 'trusted' })).toEqual(['×', 'Undo', 'Stop trusting']);
  });

  it('offers to link a contact who writes from a new address', () => {
    const reasons = [{ id: 'known-name-new-address' as const, detail: 'dana@company.co.il' }];
    const flagged = analysis({ level: 'suspicious', score: 45, reasons });
    expect(buttons(flagged)).toEqual(['×', 'This is safe', 'This is the same person']);
    expect(text({ ...flagged, samePerson: true })).toContain('both addresses belong');
    expect(buttons({ ...flagged, samePerson: true })).toEqual(['×', 'This is safe']);
  });

  it('has no buttons before the final result', () => {
    expect(buttons(analysis({ final: false, status: null }))).toEqual(['×']);
  });

  it('calls back with what was chosen', () => {
    const chosen: unknown[] = [];
    const panel = buildPanel(analysis({ level: 'danger', score: 90 }), 'en', {
      close() {},
      report: (label) => chosen.push(label),
      trust: (trust) => chosen.push(trust),
      samePerson: () => chosen.push('same'),
    });
    for (const button of panel.querySelectorAll<HTMLButtonElement>('.actions button'))
      button.click();
    expect(chosen).toEqual(['safe', 'blocked']);
  });
});

describe('showPanel', () => {
  let body: HTMLElement;
  beforeEach(() => {
    document.body.replaceChildren();
    const wrapper = document.createElement('div');
    body = document.createElement('div');
    wrapper.append(body);
    document.body.append(wrapper);
  });

  const panels = () => document.querySelectorAll('[data-phisherman-panel]');

  it('adds one panel above the body and replaces it when the result changes', () => {
    showPanel(body, analysis({ final: false, status: null }), 'en', none);
    showPanel(body, analysis({ final: false, status: null }), 'en', none);
    expect(panels().length).toBe(1);
    expect(body.previousElementSibling?.getAttribute('data-version')).toBe(
      'false:10:null:null:null:false:en',
    );

    showPanel(body, analysis(), 'en', none);
    expect(panels().length).toBe(1);
    expect(panels()[0]!.getAttribute('data-version')).toBe('true:10:used:null:null:false:en');
  });
});
