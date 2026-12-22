// The statistics page. Everything is read from this computer's storage; nothing is fetched.

import { LEARNING_SENDERS } from '../core/scan.ts';
import { summarize, verdictOf, type Stats, type Verdict } from '../core/stats.ts';
import type { AccountInfo, RowSeen, StatRecord } from '../core/types.ts';
import { nameOf, REMOVED, SIGNALS, STATUSES, TACTICS } from './names.ts';
import { fillPage, lang, text } from './text.ts';

fillPage();

const DAY = 24 * 60 * 60 * 1000;
const PAGE_SIZE = 25;
const VERDICTS: Verdict[] = ['phishing', 'suspicious', 'safe', 'incomplete'];

const byId = (id: string) => document.getElementById(id)!;
const accountSelect = byId('account') as HTMLSelectElement;
const rangeSelect = byId('range') as HTMLSelectElement;
const filterSelect = byId('filter') as HTMLSelectElement;

let accounts: Record<string, AccountInfo> = {};
let rowLog: Record<string, Record<string, RowSeen>> = {};
let records: Record<string, Record<string, StatRecord>> = {};
let recent: StatRecord[] = [];
let page = 0;

function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
}

function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  content: string | number = '',
  className = '',
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  el.textContent = String(content);
  if (className) el.className = className;
  return el;
}

function tableRow(cells: (string | number | Node)[], tag: 'td' | 'th' = 'td'): HTMLTableRowElement {
  const row = document.createElement('tr');
  for (const cell of cells) {
    const td = document.createElement(tag);
    td.append(typeof cell === 'number' ? String(cell) : cell);
    row.append(td);
  }
  return row;
}

function fillTable(id: string, head: string[], rows: (string | number | Node)[][]): void {
  const table = byId(id);
  table.replaceChildren();
  if (head.length > 0) table.append(tableRow(head, 'th'));
  if (rows.length === 0) table.append(tableRow([text('nothing')]));
  for (const row of rows) table.append(tableRow(row));
}

// A table with a bar next to each count, so the chart and its text are the same thing.
function bars(id: string, entries: [string, number][], name: (key: string) => string): void {
  const most = Math.max(1, ...entries.map(([, count]) => count));
  fillTable(
    id,
    [],
    entries.map(([key, count]) => {
      const bar = element('div', '', 'bar');
      bar.style.width = `${(count / most) * 100}%`;
      return [name(key), bar, count];
    }),
  );
}

function showCards(stats: Stats): void {
  const cards: [string, number][] = [
    [text('scanned'), stats.scanned],
    [text('flaggedInList'), stats.flaggedInList],
    [text('opened'), stats.opened],
    [text('phishing'), stats.phishing],
    [text('suspicious'), stats.suspicious],
    [text('protectedDetails'), stats.protectedDetails],
  ];
  byId('cards').replaceChildren(
    ...cards.map(([label, value]) => {
      const card = element('div', '', 'card');
      card.append(element('strong', value), element('span', label));
      return card;
    }),
  );
}

function showTimeline(stats: Stats): void {
  const most = Math.max(
    1,
    ...stats.days.map((day) => VERDICTS.reduce((sum, verdict) => sum + day[verdict], 0)),
  );
  byId('timeline').replaceChildren(
    ...stats.days.map((day) => {
      const column = element('div', '', 'column');
      column.title = `${day.day}: ${VERDICTS.map((v) => `${text(v)} ${day[v]}`).join(', ')}`;
      for (const verdict of VERDICTS) {
        if (day[verdict] === 0) continue;
        const part = element('div', '', `part ${verdict}`);
        part.style.height = `${(day[verdict] / most) * 100}%`;
        column.append(part);
      }
      return column;
    }),
  );

  byId('legend').replaceChildren(
    ...VERDICTS.map((verdict) => {
      const item = element('span');
      item.append(element('i', '', `part ${verdict}`), text(verdict));
      return item;
    }),
  );

  const busyDays = stats.days.filter((day) => VERDICTS.some((verdict) => day[verdict] > 0));
  fillTable(
    'timelineTable',
    [text('day'), ...VERDICTS.map((verdict) => text(verdict))],
    busyDays.map((day) => [day.day, ...VERDICTS.map((verdict) => day[verdict])]),
  );
}

function showRecent(): void {
  const filter = filterSelect.value;
  const shown = recent.filter((record) => {
    if (filter === 'corrections') return record.userLabel !== null;
    return !filter || verdictOf(record) === filter;
  });
  const pages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE));
  page = Math.min(page, pages - 1);

  fillTable(
    'recent',
    [
      text('date'),
      text('domain'),
      text('verdict'),
      text('score'),
      text('topReason'),
      text('caughtBy'),
      text('yourLabel'),
      '',
    ],
    shown.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map((record) => {
      let caughtBy = '-';
      if (record.level !== 'none') {
        const inList = record.rowScore !== null && record.rowScore >= 40;
        caughtBy = inList ? text('caughtList') : text('caughtOpen');
      }
      // Gmail can open a conversation by its id. Outlook's ids cannot be used in a link.
      let open: Node = document.createTextNode('');
      if (record.provider === 'gmail') {
        const link = element('a', text('open'));
        link.href = `https://mail.google.com/mail/#all/${encodeURIComponent(record.threadId)}`;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        open = link;
      }
      const reason = record.reasons[0];
      return [
        new Date(record.analyzedAt).toLocaleString(lang),
        record.senderDomain,
        text(verdictOf(record)),
        record.score,
        reason ? nameOf(SIGNALS, reason, lang) : '-',
        caughtBy,
        record.userLabel ? text(record.userLabel) : '-',
        open,
      ];
    }),
  );

  byId('page').textContent = fill(text('pageOf'), { page: page + 1, pages });
  (byId('previous') as HTMLButtonElement).disabled = page === 0;
  (byId('next') as HTMLButtonElement).disabled = page >= pages - 1;
}

function show(): void {
  const id = accountSelect.value;
  byId('empty').hidden = id !== '';
  byId('content').hidden = id === '';
  if (!id) return;

  const accountRecords = Object.values(records[id] ?? {});
  const rows = rowLog[id] ?? {};
  const now = Date.now();
  const days = Number(rangeSelect.value);

  let from: number;
  if (days > 0) {
    const start = new Date(now - (days - 1) * DAY);
    start.setHours(0, 0, 0, 0);
    from = start.getTime();
  } else {
    from = now;
    for (const record of accountRecords) from = Math.min(from, record.analyzedAt);
    for (const row of Object.values(rows)) from = Math.min(from, row.at);
  }

  const stats = summarize(rows, accountRecords, from, now);
  showCards(stats);
  showTimeline(stats);

  fillTable(
    'layers',
    [],
    [
      [text('warnedAlreadyInList'), stats.warnedAlreadyInList],
      [text('warnedOnlyWhenOpened'), stats.warnedOnlyWhenOpened],
      [text('listConfirmed'), stats.listConfirmed],
      [text('listCleared'), stats.listCleared],
    ],
  );
  bars('brands', stats.brands, (brand) => brand);
  bars('tactics', stats.tactics, (key) => nameOf(TACTICS, key, lang));
  bars('signals', stats.signals, (key) => nameOf(SIGNALS, key, lang));
  fillTable(
    'domains',
    [text('domain'), text('messages'), text('highest')],
    stats.domains.map((d) => [d.domain, d.count, d.highest]),
  );
  bars('redactions', stats.redactions, (key) => nameOf(REMOVED, key, lang));
  bars('llm', stats.llm, (key) => nameOf(STATUSES, key, lang));

  byId('corrections').textContent = fill(text('correctionsLine'), {
    safe: stats.markedSafe,
    phishing: stats.markedPhishing,
    opened: stats.opened,
  });
  byId('health').textContent = fill(text('healthLine'), {
    avg: (stats.averageMs / 1000).toFixed(1),
    slow: (stats.slowMs / 1000).toFixed(1),
  });

  recent = stats.recent;
  page = 0;
  showRecent();
}

async function load(): Promise<void> {
  const stored = await chrome.storage.local.get(['accounts', 'rowLog', 'records', 'senders']);
  accounts = (stored.accounts as typeof accounts | undefined) ?? {};
  rowLog = (stored.rowLog as typeof rowLog | undefined) ?? {};
  records = (stored.records as typeof records | undefined) ?? {};

  const chosen = accountSelect.value;
  accountSelect.replaceChildren(
    ...Object.entries(accounts).map(([id, info]) => {
      const option = element(
        'option',
        `${info.masked} (${info.provider === 'gmail' ? 'Gmail' : 'Outlook'})`,
      );
      option.value = id;
      return option;
    }),
  );
  if (chosen in accounts) accountSelect.value = chosen;

  const learned = Object.keys((stored.senders as object | undefined) ?? {}).length;
  const learning = byId('learning');
  learning.hidden = learned >= LEARNING_SENDERS;
  learning.textContent = fill(text('learning'), { n: learned, total: LEARNING_SENDERS });

  show();
}

accountSelect.addEventListener('change', show);
rangeSelect.addEventListener('change', show);
filterSelect.addEventListener('change', () => {
  page = 0;
  showRecent();
});
byId('previous').addEventListener('click', () => {
  page -= 1;
  showRecent();
});
byId('next').addEventListener('click', () => {
  page += 1;
  showRecent();
});

// The records as they are stored. They hold no text from the messages.
byId('export').addEventListener('click', () => {
  const id = accountSelect.value;
  const data = { account: accounts[id], rows: rowLog[id] ?? {}, records: records[id] ?? {} };
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }),
  );
  const link = element('a');
  link.href = url;
  link.download = `phisherman-${id}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
});

byId('deleteAccount').addEventListener('click', () => {
  const id = accountSelect.value;
  if (!id || !confirm(text('deleteAccountConfirm'))) return;
  delete accounts[id];
  delete rowLog[id];
  delete records[id];
  void chrome.storage.local.set({ accounts, rowLog, records }).then(load);
});

// New results show up while the page is open.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && ('records' in changes || 'accounts' in changes)) void load();
});

void load();
