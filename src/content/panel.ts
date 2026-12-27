// The panel shown above an opened message: the verdict, the reasons, and the model's explanation.
// Everything is put in with textContent, so nothing from the message or the model can become HTML.

import type { AnalysisMessage } from '../core/messages.ts';
import type { LlmStatus, Trust, UserLabel } from '../core/types.ts';
import { reasonParts, type Lang } from './badge.ts';

type State = 'checking' | 'danger' | 'suspicious' | 'safe' | 'known' | 'incomplete' | 'marked';

export interface PanelActions {
  close: () => void;
  report: (label: UserLabel | null) => void;
  trust: (trust: Trust | null) => void;
  samePerson: () => void;
}

const TEXT = {
  en: {
    checking: 'Checking this message…',
    stillChecking: 'Still analysing the wording…',
    danger: 'Likely phishing',
    suspicious: 'Suspicious',
    safe: 'No signs of phishing found',
    known: 'Known sender, no signs of phishing',
    incomplete: 'Not fully analysed. Local checks found nothing.',
    why: 'Why:',
    quotes: 'Sentences that raised suspicion:',
    advice:
      'Do not click links or open attachments in this message. If it claims to be from an organisation you use, go to its website yourself.',
    notAnalysed: 'The wording was not analysed:',
    details: 'Details',
    ruleScore: 'Score from local checks',
    modelScore: 'Score from wording analysis',
    status: 'Wording analysis',
    removed: 'Personal details removed before sending',
    allReasons: 'All findings',
    none: 'none',
    close: 'Hide',
    marked: '',
    markedSafe: 'You marked this message as safe.',
    markedPhishing: 'You marked this message as phishing.',
    markSafe: 'This is safe',
    markPhishing: 'This is phishing',
    undo: 'Undo',
    trust: 'Trust this sender',
    block: 'Block this sender',
    trusted: 'You trust this sender.',
    blocked: 'You blocked this sender.',
    untrust: 'Stop trusting',
    unblock: 'Unblock',
    samePerson: 'This is the same person',
    linked: 'Noted: both addresses belong to the same person.',
  },
  he: {
    checking: 'בודק את ההודעה…',
    stillChecking: 'עדיין מנתח את הניסוח…',
    danger: 'כנראה פישינג',
    suspicious: 'חשודה',
    safe: 'לא נמצאו סימני פישינג',
    known: 'שולח מוכר, לא נמצאו סימני פישינג',
    incomplete: 'לא נבדקה עד הסוף. הבדיקות המקומיות לא מצאו כלום.',
    why: 'למה:',
    quotes: 'משפטים שעוררו חשד:',
    advice:
      'לא ללחוץ על קישורים ולא לפתוח קבצים בהודעה הזו. אם היא מתיימרת להגיע מגוף שאתה עובד איתו, היכנס לאתר שלו בעצמך.',
    notAnalysed: 'הניסוח לא נבדק:',
    details: 'פרטים',
    ruleScore: 'ציון הבדיקות המקומיות',
    modelScore: 'ציון ניתוח הניסוח',
    status: 'ניתוח הניסוח',
    removed: 'פרטים אישיים שהוסרו לפני השליחה',
    allReasons: 'כל הממצאים',
    none: 'אין',
    close: 'הסתרה',
    marked: '',
    markedSafe: 'סימנת את ההודעה הזו כבטוחה.',
    markedPhishing: 'סימנת את ההודעה הזו כפישינג.',
    markSafe: 'זו הודעה בטוחה',
    markPhishing: 'זה פישינג',
    undo: 'ביטול',
    trust: 'לסמוך על השולח',
    block: 'לחסום את השולח',
    trusted: 'השולח מסומן כמהימן.',
    blocked: 'חסמת את השולח.',
    untrust: 'הפסקת אמון',
    unblock: 'ביטול החסימה',
    samePerson: 'זה אותו אדם',
    linked: 'נרשם: שתי הכתובות שייכות לאותו אדם.',
  },
};

const STATUS_TEXT: Record<LlmStatus, Record<Lang, string>> = {
  used: { en: 'done', he: 'בוצע' },
  cached: { en: 'done earlier for the same text', he: 'בוצע קודם על אותו טקסט' },
  skipped_known_clean: { en: 'not needed for a known sender', he: 'לא נדרש לשולח מוכר' },
  skipped_local_only: { en: 'turned off in the settings', he: 'כבוי בהגדרות' },
  skipped_no_consent: { en: 'not turned on yet', he: 'עוד לא הופעל' },
  skipped_budget: { en: 'the daily limit was reached', he: 'הגעת למגבלה היומית' },
  skipped_empty: { en: 'too little text to analyse', he: 'מעט מדי טקסט לבדיקה' },
  failed_guard: {
    en: 'the text could not be cleaned well enough to send',
    he: 'לא הצלחנו לנקות את הטקסט מספיק כדי לשלוח אותו',
  },
  failed_network: { en: 'the service did not answer', he: 'השירות לא ענה' },
  failed_quota: { en: 'the service is busy right now', he: 'השירות עמוס כרגע' },
  failed_auth: { en: 'a problem with the service key', he: 'בעיה במפתח של השירות' },
  failed_blocked: { en: 'the service refused this message', he: 'השירות סירב לבדוק את ההודעה' },
  failed_invalid: { en: 'the answer could not be used', he: 'לא היה אפשר להשתמש בתשובה' },
};

const STYLE = `
  :host { all: initial; display: block; margin: 8px 0 12px; }
  .panel {
    font: 14px/1.5 Arial, sans-serif;
    color: #202124;
    background: #fff;
    border: 1px solid #dadce0;
    border-inline-start: 4px solid var(--color);
    border-radius: 8px;
    padding: 10px 14px;
  }
  .danger { --color: #b3261e; }
  .suspicious { --color: #b25e00; }
  .safe, .known { --color: #1e6b3a; }
  .checking, .incomplete { --color: #5f6368; }
  .marked { --color: #3c4043; }
  .actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin-top: 8px; }
  .actions button { border: 1px solid #dadce0; padding: 2px 12px; color: #1a56c4; }
  .actions button:hover { background: #f1f3f4; }
  .head { display: flex; align-items: center; gap: 8px; }
  .title { font-weight: bold; color: var(--color); flex: 1; }
  .brand { color: #5f6368; font-size: 12px; }
  svg { width: 18px; height: 18px; flex: none; color: var(--color); }
  button {
    font: inherit; border: none; background: none; cursor: pointer;
    color: #5f6368; min-width: 24px; min-height: 24px; border-radius: 4px;
  }
  button:focus-visible, summary:focus-visible { outline: 2px solid #1a73e8; }
  p { margin: 6px 0; }
  ul { margin: 4px 0; padding-inline-start: 20px; }
  .quote { font-style: italic; }
  .advice { font-weight: bold; }
  .muted { color: #5f6368; }
  details { margin-top: 6px; color: #5f6368; font-size: 13px; }
  summary { cursor: pointer; }
`;

// Messages hidden with the close button, until the page is reloaded.
const closed = new Set<string>();

function stateOf(analysis: AnalysisMessage): State {
  if (analysis.userLabel) return 'marked';
  if (analysis.level === 'danger') return 'danger';
  if (analysis.level === 'suspicious') return 'suspicious';
  // A result from the rules alone is never shown as safe.
  if (!analysis.final) return 'checking';
  if (analysis.status === 'used' || analysis.status === 'cached') return 'safe';
  if (analysis.status === 'skipped_known_clean') return 'known';
  return 'incomplete';
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  text = '',
  className = '',
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (text) el.textContent = text;
  if (className) el.className = className;
  return el;
}

// Each state has its own shape, so the colour is not the only sign.
function icon(state: State): SVGSVGElement {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  const shape = document.createElementNS(ns, 'path');
  const paths: Record<State, string> = {
    danger: 'M8 2h8l6 6v8l-6 6H8l-6-6V8z M11 7h2v7h-2z M11 16h2v2h-2z',
    suspicious: 'M12 2 1 21h22z M11 9h2v6h-2z M11 17h2v2h-2z',
    safe: 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M10 16.5 5.5 12l1.4-1.4 3.1 3.1 7.1-7.1 1.4 1.4z',
    known:
      'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M10 16.5 5.5 12l1.4-1.4 3.1 3.1 7.1-7.1 1.4 1.4z',
    checking: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
    marked: 'M5 2h2v20H5z M7 3h12l-3 5 3 5H7z',
    incomplete: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z',
  };
  shape.setAttribute('d', paths[state]);
  if (state === 'checking' || state === 'incomplete') {
    shape.setAttribute('fill', 'none');
    shape.setAttribute('stroke', 'currentColor');
    shape.setAttribute('stroke-width', '2');
    shape.setAttribute('stroke-dasharray', '4 3');
  } else {
    shape.setAttribute('fill', 'currentColor');
    shape.setAttribute('fill-rule', 'evenodd');
  }
  svg.append(shape);
  return svg;
}

function reasonItem(reason: AnalysisMessage['reasons'][number], lang: Lang): HTMLLIElement {
  const item = element('li');
  reasonParts(reason, lang).forEach((part, i) => {
    // Odd parts are details such as domains; <bdi> keeps their direction inside Hebrew text.
    item.append(i % 2 === 1 ? element('bdi', part) : part);
  });
  return item;
}

function detailsBox(analysis: AnalysisMessage, lang: Lang): HTMLDetailsElement {
  const t = TEXT[lang];
  const box = element('details');
  box.append(element('summary', t.details));

  const lines = [
    `${t.ruleScore}: ${analysis.ruleScore}`,
    `${t.modelScore}: ${analysis.modelScore ?? '-'}`,
    `${t.status}: ${analysis.status ? STATUS_TEXT[analysis.status][lang] : '…'}`,
  ];
  const removed = Object.entries(analysis.redaction).map(([tag, count]) => `${tag} ${count}`);
  lines.push(`${t.removed}: ${removed.length > 0 ? removed.join(', ') : t.none}`);
  for (const line of lines) box.append(element('p', line));

  if (analysis.reasons.length > 0) {
    box.append(element('p', t.allReasons));
    const list = element('ul');
    for (const reason of analysis.reasons) list.append(reasonItem(reason, lang));
    box.append(list);
  }
  return box;
}

// The buttons under the verdict: the user's own verdict, then trust or block of the sender.
function actionsRow(analysis: AnalysisMessage, lang: Lang, actions: PanelActions): HTMLElement {
  const t = TEXT[lang];
  const state = stateOf(analysis);
  const row = element('div', '', 'actions');
  const button = (text: string, onClick: () => void) => {
    const el = element('button', text);
    el.addEventListener('click', onClick);
    row.append(el);
  };

  if (analysis.userLabel) button(t.undo, () => actions.report(null));
  else if (state === 'danger' || state === 'suspicious') {
    button(t.markSafe, () => actions.report('safe'));
  } else button(t.markPhishing, () => actions.report('phishing'));

  if (analysis.trust === 'trusted') {
    row.append(element('span', t.trusted, 'muted'));
    button(t.untrust, () => actions.trust(null));
  } else if (analysis.trust === 'blocked') {
    row.append(element('span', t.blocked, 'muted'));
    button(t.unblock, () => actions.trust(null));
  } else if (analysis.userLabel === 'safe') {
    button(t.trust, () => actions.trust('trusted'));
  } else if (analysis.userLabel === 'phishing' || state === 'danger') {
    button(t.block, () => actions.trust('blocked'));
  }

  // Only when the name matched a contact at another address.
  if (analysis.samePerson) row.append(element('span', t.linked, 'muted'));
  else if (analysis.reasons.some((r) => r.id === 'known-name-new-address')) {
    button(t.samePerson, actions.samePerson);
  }
  return row;
}

export function buildPanel(
  analysis: AnalysisMessage,
  lang: Lang,
  actions: PanelActions,
): HTMLElement {
  const t = TEXT[lang];
  const state = stateOf(analysis);
  const warning = state === 'danger' || state === 'suspicious';

  const panel = element('div', '', `panel ${state}`);
  panel.setAttribute('role', 'status');
  panel.setAttribute('aria-live', 'polite');
  panel.dir = lang === 'he' ? 'rtl' : 'ltr';

  const head = element('div', '', 'head');
  let title = t[state];
  if (analysis.userLabel) title = analysis.userLabel === 'safe' ? t.markedSafe : t.markedPhishing;
  const score = state === 'checking' || state === 'marked' ? '' : ` · ${analysis.score}/100`;
  const close = element('button', '×');
  close.setAttribute('aria-label', t.close);
  close.title = t.close;
  close.addEventListener('click', actions.close);
  head.append(
    icon(state),
    element('span', title + score, 'title'),
    element('span', 'Phisherman', 'brand'),
    close,
  );
  panel.append(head);

  if (warning) {
    // The model's explanation when there is one, otherwise the first finding.
    if (analysis.explanation) panel.append(element('p', analysis.explanation));

    if (analysis.reasons.length > 0) {
      panel.append(element('p', t.why));
      const list = element('ul');
      for (const reason of analysis.reasons.slice(0, 4)) list.append(reasonItem(reason, lang));
      panel.append(list);
    }

    if (analysis.evidence.length > 0) {
      panel.append(element('p', t.quotes));
      const list = element('ul');
      for (const item of analysis.evidence) {
        const line = element('li');
        // Each part keeps its own direction, so an English quote reads right in Hebrew.
        line.append(element('bdi', `“${item.quote}”`, 'quote'), ' — ', element('bdi', item.reason));
        list.append(line);
      }
      panel.append(list);
    }

    if (state === 'danger') panel.append(element('p', t.advice, 'advice'));
  }

  if (!analysis.final && state !== 'checking') panel.append(element('p', t.stillChecking, 'muted'));

  const skipped =
    analysis.final &&
    analysis.status &&
    !['used', 'cached', 'skipped_known_clean'].includes(analysis.status);
  if (skipped && analysis.status && state !== 'marked') {
    panel.append(element('p', `${t.notAnalysed} ${STATUS_TEXT[analysis.status][lang]}.`, 'muted'));
  }

  if (analysis.final) panel.append(actionsRow(analysis, lang, actions));
  if (state !== 'checking') panel.append(detailsBox(analysis, lang));
  return panel;
}

// Puts the panel in front of `before`, or updates the one already there.
export function showPanel(
  before: Element,
  analysis: AnalysisMessage,
  lang: Lang,
  actions: Omit<PanelActions, 'close'>,
): void {
  const parent = before.parentElement;
  if (!parent) return;
  const old = [...parent.children].find(
    (child) => child.getAttribute('data-phisherman-panel') === analysis.messageId,
  );

  if (closed.has(analysis.messageId)) {
    old?.remove();
    return;
  }
  // Gmail redraws the page often; the panel is only rebuilt when the result changed.
  const { final, score, status, userLabel, trust, samePerson } = analysis;
  const version = `${final}:${score}:${status}:${userLabel}:${trust}:${samePerson}:${lang}`;
  if (old?.getAttribute('data-version') === version) return;
  old?.remove();

  const host = document.createElement('div');
  host.setAttribute('data-phisherman-panel', analysis.messageId);
  host.setAttribute('data-version', version);
  const shadow = host.attachShadow({ mode: 'closed' });
  const style = element('style', STYLE);
  shadow.append(
    style,
    buildPanel(analysis, lang, {
      ...actions,
      close: () => {
        closed.add(analysis.messageId);
        host.remove();
      },
    }),
  );
  parent.insertBefore(host, before);
}
