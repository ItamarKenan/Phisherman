// Numbers for the dashboard, worked out from the stored records. Kept apart from the page so
// they can be tested.

import { domainOf, mainDomain } from './domains.ts';
import { SUSPICIOUS_FROM } from './scan.ts';
import type { Provider } from './config/hosts.ts';
import type { Analysis, ReasonId, RowSeen, StatRecord } from './types.ts';

export type Verdict = 'safe' | 'suspicious' | 'phishing' | 'incomplete';

export function maskEmail(email: string): string {
  const [local = '', domain = ''] = email.split('@');
  return `${local.slice(0, 2)}•••@${domain}`;
}

export function recordOf(
  analysis: Analysis,
  provider: Provider,
  rowScore: number | null,
  ms: number,
): StatRecord {
  const brandIds: ReasonId[] = ['brand-name', 'brand-mention'];
  return {
    messageId: analysis.messageId,
    threadId: analysis.threadId,
    provider,
    senderDomain: mainDomain(domainOf(analysis.senderEmail)),
    rowScore,
    ruleScore: analysis.ruleScore,
    modelScore: analysis.modelScore,
    score: analysis.score,
    level: analysis.level,
    complete: ['used', 'cached', 'skipped_known_clean'].includes(analysis.llmStatus),
    reasons: analysis.reasons.map((reason) => reason.id),
    brands: analysis.reasons
      .filter((reason) => brandIds.includes(reason.id) && reason.detail)
      .map((reason) => reason.detail ?? ''),
    tactics: (analysis.llm?.tactics ?? []).filter((tactic) => tactic !== 'none'),
    llmStatus: analysis.llmStatus,
    redaction: analysis.redaction,
    userLabel: analysis.userLabel,
    ms,
    analyzedAt: analysis.analyzedAt,
  };
}

export function verdictOf(record: StatRecord): Verdict {
  if (record.level === 'danger') return 'phishing';
  if (record.level === 'suspicious') return 'suspicious';
  return record.complete ? 'safe' : 'incomplete';
}

// Local date, YYYY-MM-DD.
export function dayOf(time: number): string {
  const date = new Date(time);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function addTo(counts: Record<string, number>, key: string, amount = 1): void {
  counts[key] = (counts[key] ?? 0) + amount;
}

// The largest counts first.
function top(counts: Record<string, number>, limit = 8): [string, number][] {
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit);
}

export interface Stats {
  scanned: number;
  flaggedInList: number;
  opened: number;
  phishing: number;
  suspicious: number;
  protectedDetails: number;
  days: { day: string; safe: number; suspicious: number; phishing: number; incomplete: number }[];
  warnedAlreadyInList: number;
  warnedOnlyWhenOpened: number;
  listConfirmed: number;
  listCleared: number;
  brands: [string, number][];
  tactics: [string, number][];
  signals: [string, number][];
  domains: { domain: string; count: number; highest: number }[];
  redactions: [string, number][];
  llm: [string, number][];
  markedSafe: number;
  markedPhishing: number;
  averageMs: number;
  slowMs: number; // 90% of the checks took less than this
  recent: StatRecord[];
}

export function summarize(
  rows: Record<string, RowSeen>,
  records: StatRecord[],
  from: number,
  now: number,
): Stats {
  const opened = records
    .filter((record) => record.analyzedAt >= from && record.analyzedAt <= now)
    .sort((a, b) => b.analyzedAt - a.analyzedAt);
  const seen = Object.values(rows).filter((row) => row.at >= from && row.at <= now);
  const count = (verdict: Verdict) => opened.filter((r) => verdictOf(r) === verdict).length;

  // One entry per day in the range, so days with nothing still show.
  const days: Stats['days'] = [];
  const byDay = new Map<string, Stats['days'][number]>();
  const date = new Date(from);
  date.setHours(0, 0, 0, 0);
  while (date.getTime() <= now) {
    const entry = {
      day: dayOf(date.getTime()),
      safe: 0,
      suspicious: 0,
      phishing: 0,
      incomplete: 0,
    };
    days.push(entry);
    byDay.set(entry.day, entry);
    date.setDate(date.getDate() + 1);
  }

  const brands: Record<string, number> = {};
  const tactics: Record<string, number> = {};
  const signals: Record<string, number> = {};
  const redactions: Record<string, number> = {};
  const llm: Record<string, number> = {};
  const domains = new Map<string, { domain: string; count: number; highest: number }>();

  for (const record of opened) {
    const day = byDay.get(dayOf(record.analyzedAt));
    if (day) day[verdictOf(record)] += 1;

    for (const brand of record.brands) addTo(brands, brand);
    for (const tactic of record.tactics) addTo(tactics, tactic);
    for (const id of record.reasons) addTo(signals, id);
    // Links are replaced too, but they are not personal details.
    for (const [kind, n] of Object.entries(record.redaction)) {
      if (kind !== 'URL') addTo(redactions, kind, n);
    }
    addTo(llm, record.llmStatus);

    const domain = domains.get(record.senderDomain) ?? {
      domain: record.senderDomain,
      count: 0,
      highest: 0,
    };
    domain.count += 1;
    domain.highest = Math.max(domain.highest, record.score);
    domains.set(record.senderDomain, domain);
  }

  const warned = opened.filter((r) => r.level !== 'none');
  const flaggedBefore = (r: StatRecord) => r.rowScore !== null && r.rowScore >= SUSPICIOUS_FROM;
  const times = opened.map((r) => r.ms).sort((a, b) => a - b);

  return {
    scanned: seen.length,
    flaggedInList: seen.filter((row) => row.score >= SUSPICIOUS_FROM).length,
    opened: opened.length,
    phishing: count('phishing'),
    suspicious: count('suspicious'),
    protectedDetails: Object.values(redactions).reduce((sum, n) => sum + n, 0),
    days,
    warnedAlreadyInList: warned.filter(flaggedBefore).length,
    warnedOnlyWhenOpened: warned.filter((r) => !flaggedBefore(r)).length,
    listConfirmed: opened.filter((r) => flaggedBefore(r) && r.level !== 'none').length,
    listCleared: opened.filter((r) => flaggedBefore(r) && r.level === 'none').length,
    brands: top(brands),
    tactics: top(tactics),
    signals: top(signals),
    domains: [...domains.values()]
      .filter((domain) => domain.highest >= SUSPICIOUS_FROM)
      .sort((a, b) => b.highest - a.highest || b.count - a.count)
      .slice(0, 8),
    redactions: top(redactions, 20),
    llm: top(llm, 20),
    markedSafe: opened.filter((r) => r.userLabel === 'safe').length,
    markedPhishing: opened.filter((r) => r.userLabel === 'phishing').length,
    averageMs: times.length > 0 ? Math.round(times.reduce((a, b) => a + b, 0) / times.length) : 0,
    slowMs: times.length > 0 ? (times[Math.ceil(times.length * 0.9) - 1] ?? 0) : 0,
    recent: opened,
  };
}
