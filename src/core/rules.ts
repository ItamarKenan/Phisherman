// Second layer, local part: rules on the full message once it is open.
// It adds the checks that need the body (links, hidden text) and what Gmail shows around the
// message (warnings, "via"). The first-layer checks run again on the full message as well.

import {
  brandOwns,
  domainOf,
  hasForeignLetters,
  imitatedDomain,
  isUnder,
  mainDomain,
  topLevelDomain,
} from './domains.ts';
import { BRANDS, FREE_MAIL, PRESSURE_WORDS, RISKY_TLDS } from './lists.ts';
import { levelOf, pointsFor, scanRow, type History } from './scan.ts';
import type { LlmAnswer, Link, OpenMessage, Reason, ReasonId, ScanResult } from './types.ts';

const POINTS: Partial<Record<ReasonId, number>> = {
  'link-mismatch': 45,
  'link-lookalike': 50,
  'link-ip': 35,
  'link-userinfo': 40,
  'link-risky-tld': 12,
  'new-domain': 40,
  'hidden-text': 20,
  'hidden-instructions': 45,
  'provider-warning': 60,
  'unverified-sender': 30,
  'sent-via': 10,
};

// Strong findings. When one of them fired, the language model can raise the score but not lower it.
const HIGH: ReasonId[] = [
  'brand-name',
  'lookalike',
  'foreign-letters',
  'known-name-new-address',
  'double-extension',
  'dangerous-file',
  'link-mismatch',
  'link-lookalike',
  'link-ip',
  'link-userinfo',
  'new-domain',
  'hidden-instructions',
  'unverified-sender',
];

export const NEW_DOMAIN_DAYS = 30;

export interface MessageCheck extends ScanResult {
  ruleScore: number; // the rules alone, before the floor
  floor: number; // the lowest the final score may be
}
const MAX_DOMAIN_LOOKUPS = 5;

// Text that tries to talk to an automatic analyser, like the language model in the next step.
const INSTRUCTIONS = [
  /ignore (all |any )?(previous|prior|above) (instructions|rules)/i,
  /disregard (all |any )?(previous|prior|above)/i,
  /(classify|mark) (this|it|the message) as (safe|legitimate)/i,
  /\b(system|assistant)\s*:/i,
  /risk[_ ]score/i,
  /do not flag/i,
  /התעלם מ(ה)?(הוראות|כל)/,
  /(סווג|סמן) (את ההודעה )?כ(בטוח|תקין)/,
  /ציון סיכון/,
];

const PROVIDER_WARNING = /dangerous|phishing|be careful|suspicious|מסוכנ|פישינג|זהירות|היזהר|חשוד/i;
const PROVIDER_UNVERIFIED =
  /could ?n[o']t verify|can'?t verify|unverified|not verified|לא \S+ לאמת|לא אומת/i;

export function hostOf(href: string): string {
  try {
    return new URL(href).hostname.toLowerCase();
  } catch {
    return '';
  }
}

// A link text such as "www.paypal.com" or "https://paypal.com/login" names a domain.
export function domainInText(text: string): string | null {
  const match = text.trim().match(/^(?:https?:\/\/)?((?:[a-z0-9-]+\.)+[a-z]{2,})(?:[/:?#]\S*)?$/i);
  return match ? match[1]!.toLowerCase() : null;
}

function isIpAddress(host: string): boolean {
  return (
    /^\d{1,3}(\.\d{1,3}){3}$/.test(host) ||
    host.startsWith('[') ||
    /^(0x[0-9a-f]+|\d{8,})$/i.test(host)
  );
}

function trustedDomain(host: string): boolean {
  return (
    FREE_MAIL.some((domain) => isUnder(host, domain)) ||
    BRANDS.some((brand) => brandOwns(brand, host))
  );
}

// The registrable domains whose age we want to know: the sender's and a few link targets.
export function domainsToCheck(message: OpenMessage): string[] {
  const hosts = [domainOf(message.senderEmail), ...message.links.map((link) => hostOf(link.href))];
  const domains: string[] = [];
  for (const host of hosts) {
    if (!host || isIpAddress(host) || trustedDomain(host)) continue;
    const domain = mainDomain(host);
    if (!domains.includes(domain)) domains.push(domain);
    if (domains.length === MAX_DOMAIN_LOOKUPS) break;
  }
  return domains;
}

function checkLinks(
  links: Link[],
  add: (id: ReasonId, detail?: string) => void,
  critical: () => void,
) {
  for (const link of links) {
    const host = hostOf(link.href);
    if (!host) continue;

    const shown = domainInText(link.text);
    if (shown && mainDomain(shown) !== mainDomain(host)) {
      add('link-mismatch', `${shown} → ${host}`);
      // Showing a bank's address and leading somewhere else is enough on its own.
      if (BRANDS.some((brand) => brandOwns(brand, shown))) critical();
    }

    if (hasForeignLetters(host)) {
      add('link-lookalike', host);
      critical();
    } else {
      const imitated = imitatedDomain(host);
      if (imitated) add('link-lookalike', `${host} (${imitated})`);
    }

    if (isIpAddress(host)) add('link-ip', host);
    if (/^https?:\/\/[^/?#]*@/i.test(link.href)) add('link-userinfo', host);
    if (RISKY_TLDS.includes(topLevelDomain(host))) add('link-risky-tld', host);
  }
}

// ages: days since each domain was registered, or null when we could not find out.
export function checkMessage(
  message: OpenMessage,
  history: History,
  ages: Record<string, number | null>,
): MessageCheck {
  const first = scanRow(
    {
      threadId: message.threadId,
      lastMessageId: message.messageId,
      senderName: message.senderName,
      senderEmail: message.senderEmail,
      subject: message.subject,
      snippet: message.body.slice(0, 300),
      attachments: message.attachments,
      unread: false,
    },
    history,
  );

  const reasons: Reason[] = [...first.reasons];
  let score = first.score;
  let floor = 0;

  const add = (id: ReasonId, detail?: string) => {
    if (reasons.some((r) => r.id === id)) return;
    reasons.push({ id, detail: detail?.slice(0, 200) });
    score += POINTS[id] ?? 0;
  };
  const critical = () => {
    floor = Math.max(floor, 70);
  };

  checkLinks(message.links, add, critical);

  for (const [domain, days] of Object.entries(ages)) {
    if (days !== null && days < NEW_DOMAIN_DAYS) add('new-domain', `${domain} (${days})`);
  }

  // Many newsletters hide a preview line, so hidden text only counts when it says something.
  if (INSTRUCTIONS.some((pattern) => pattern.test(message.hiddenText))) {
    add('hidden-instructions');
    floor = Math.max(floor, 40);
  } else {
    const hidden = message.hiddenText.toLowerCase();
    const asksForDetails = [...PRESSURE_WORDS.credentials!, ...PRESSURE_WORDS.payment!].some(
      (word) => hidden.includes(word),
    );
    if (asksForDetails) add('hidden-text');
  }

  if (PROVIDER_WARNING.test(message.notice)) {
    add('provider-warning');
    critical();
  } else if (PROVIDER_UNVERIFIED.test(message.notice)) {
    add('unverified-sender');
  }

  const via = message.headerText.match(/\b(?:via|באמצעות)\s+((?:[a-z0-9-]+\.)+[a-z]{2,})/i)?.[1];
  if (via && mainDomain(via.toLowerCase()) !== mainDomain(domainOf(message.senderEmail))) {
    add('sent-via', via.toLowerCase());
  }

  // A brand name in the sender together with a bad link, a new domain or a risky file.
  const ids = reasons.map((r) => r.id);
  const strong: ReasonId[] = ['link-mismatch', 'new-domain', 'double-extension', 'dangerous-file'];
  if (ids.includes('brand-name') && strong.some((id) => ids.includes(id))) critical();

  // The user blocked this sender.
  if (ids.includes('blocked-sender')) floor = Math.max(floor, 85);

  // Strongest findings first, so the panel's short list shows the ones that matter.
  const weight = (id: ReasonId) => POINTS[id] ?? pointsFor(id);
  reasons.sort((a, b) => weight(b.id) - weight(a.id));

  const ruleScore = Math.min(score, 100);
  if (ids.some((id) => HIGH.includes(id))) floor = Math.max(floor, ruleScore);
  score = Math.max(ruleScore, floor);
  return { threadId: message.threadId, score, level: levelOf(score), reasons, ruleScore, floor };
}

// Rules and the model together: the model gets more weight, but it cannot go below the floor.
// The model's share of the final score. eval/calibrate.py checks other values on the dev split.
export const MODEL_WEIGHT = 0.6;

export function finalScore(check: MessageCheck, answer: LlmAnswer | null): number {
  if (!answer) return check.score;

  let floor = check.floor;
  if (answer.riskScore >= 80 && answer.confidence === 'high') floor = Math.max(floor, 70);
  if (answer.injectionSuspected) floor = Math.max(floor, 40);

  const blend = Math.round((1 - MODEL_WEIGHT) * check.ruleScore + MODEL_WEIGHT * answer.riskScore);
  return Math.min(Math.max(blend, floor), 100);
}
