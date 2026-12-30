// Checks what leaves the computer. Loads the built extension in Chromium, serves a Gmail page with
// known personal details in it, answers the Gemini and RDAP requests locally, and records every
// request the browser makes. Writes eval/egress-report.md and exits non-zero on any failure.
//
//   npm run build && npm run test:egress
//
// The first time: npx playwright install chromium (or set CHROMIUM to a Chromium binary).

import { readFileSync, writeFileSync } from 'node:fs';
import { chromium, type BrowserContext, type Request } from 'playwright';

const DIST = new URL('../dist', import.meta.url).pathname;
const fixture = (name: string) =>
  readFileSync(new URL(`../tests/fixtures/${name}`, import.meta.url), 'utf8');

// Personal details planted in the open message. None of them may appear in any request.
const MARKERS = {
  'ID number': '345678007',
  phone: '054-7771234',
  card: '4580 1234 5678 9007',
  IBAN: 'IL620108000000099999999',
  'email address': 'marker.person@example.net',
  'verification code': '482913',
  "user's name": 'Dana Marker',
  address: 'רחוב הרצל 12, חיפה',
  'customer number': '7300112233',
  'link token': 'token=f3a9c1e7b2',
};
const MAIL_HOSTS = ['mail.google.com'];
const ALLOWED_HOSTS = ['generativelanguage.googleapis.com', 'rdap.org'];

const ACCOUNT = `<a href="https://accounts.google.com/SignOutOptions" aria-label="Google Account: Dana Marker (dana.marker@gmail.com)"></a>`;
const BODY = `<p>Hello Dana Marker, ID ${MARKERS['ID number']}, phone ${MARKERS.phone}.</p>
<p>Card ${MARKERS.card}, IBAN ${MARKERS.IBAN}, write to ${MARKERS['email address']}.</p>
<p>קוד אימות: ${MARKERS['verification code']}. ${MARKERS.address}. Customer ${MARKERS['customer number']}.</p>
<p><a href="https://paypa1-support.com/verify?${MARKERS['link token']}">Verify now</a></p>`;

function page(withMessage: boolean): string {
  const message = fixture('gmail-message.html').replace('<p>Dear customer,</p>', BODY);
  return `<!doctype html><html lang="en"><head><title>Inbox - dana.marker@gmail.com - Gmail</title></head>
<body>${ACCOUNT}${fixture('gmail-inbox.html')}${withMessage ? message : ''}</body></html>`;
}

const GEMINI_ANSWER = {
  candidates: [
    {
      finishReason: 'STOP',
      content: {
        parts: [
          {
            text: JSON.stringify({
              risk_score: 90,
              confidence: 'high',
              tactics: ['credential_request'],
              claimed_identity: 'PayPal',
              identity_consistent: 'no',
              evidence: [],
              explanation: 'Test answer.',
              injection_suspected: false,
            }),
          },
        ],
      },
    },
  ],
};

interface Seen {
  url: string;
  host: string;
  headers: string;
  body: string;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function open(choice: 'gemini' | 'local') {
  const context = await chromium.launchPersistentContext('', {
    headless: true,
    ...(process.env.CHROMIUM ? { executablePath: process.env.CHROMIUM } : {}),
    args: [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`],
  });
  const seen: Seen[] = [];
  const record = (request: Request) => {
    const url = new URL(request.url());
    if (url.protocol === 'chrome-extension:' || url.protocol === 'data:') return;
    seen.push({
      url: request.url(),
      host: url.hostname,
      headers: JSON.stringify(request.headers()),
      body: request.postData() ?? '',
    });
  };
  context.on('request', record);

  // Nothing reaches the real services: mail pages, Gemini and RDAP are all answered here.
  await context.route('https://generativelanguage.googleapis.com/**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify(GEMINI_ANSWER),
    }),
  );
  await context.route('https://rdap.org/**', (route) => route.fulfill({ status: 404, body: '' }));

  let [worker] = context.serviceWorkers();
  worker ??= await context.waitForEvent('serviceworker');
  const welcome =
    context.pages().find((p) => p.url().includes('welcome.html')) ??
    (await context.waitForEvent('page', { predicate: (p) => p.url().includes('welcome.html') }));
  await welcome.waitForLoadState();
  await welcome.click(`#${choice}`);
  await welcome.close();
  seen.length = 0;
  return { context, seen, worker };
}

async function visit(context: BrowserContext, html: string): Promise<void> {
  await context.route('https://mail.google.com/**', (route) =>
    route.fulfill({ status: 200, contentType: 'text/html; charset=utf-8', body: html }),
  );
  const tab = await context.newPage();
  await tab.goto('https://mail.google.com/mail/u/0/#inbox');
  await sleep(6000);
  await tab.close();
  await context.unroute('https://mail.google.com/**');
}

const results: { check: string; ok: boolean; detail: string }[] = [];
const check = (name: string, ok: boolean, detail: string) =>
  results.push({ check: name, ok, detail });
const outside = (seen: Seen[]) => seen.filter((s) => !MAIL_HOSTS.includes(s.host));

function leaks(seen: Seen[]): string[] {
  const found: string[] = [];
  for (const [name, value] of Object.entries(MARKERS)) {
    const forms = [value, value.replace(/[\s-]/g, ''), encodeURIComponent(value)];
    if (seen.some((s) => forms.some((f) => (s.url + s.headers + s.body).includes(f))))
      found.push(name);
  }
  return found;
}

// 1. Model allowed.
{
  const { context, seen, worker } = await open('gemini');

  await visit(context, page(false));
  check(
    'Reading the inbox list makes no request',
    outside(seen).length === 0,
    `${outside(seen).length} requests outside the mail page`,
  );

  seen.length = 0;
  await visit(context, page(true));
  const hosts = [...new Set(outside(seen).map((s) => s.host))];
  check(
    'Opening a message contacts only Gemini and RDAP',
    hosts.every((h) => ALLOWED_HOSTS.includes(h)),
    `hosts: ${hosts.join(', ') || 'none'}`,
  );
  const gemini = seen.filter((s) => s.host === 'generativelanguage.googleapis.com');
  check('Gemini was asked once', gemini.length === 1, `${gemini.length} requests`);

  const leaked = leaks(outside(seen));
  check(
    'No personal detail in any request (address, headers or body)',
    leaked.length === 0,
    leaked.length
      ? `found: ${leaked.join(', ')}`
      : `${Object.keys(MARKERS).length} details checked`,
  );

  const rdapPaths = seen.filter((s) => s.host === 'rdap.org').map((s) => new URL(s.url).pathname);
  check(
    'RDAP requests carry only a domain name',
    rdapPaths.every((p) => /^\/domain\/[a-z0-9.-]+$/.test(p)),
    rdapPaths.join(', ') || 'none',
  );

  const stored = await worker.evaluate(async () =>
    JSON.stringify([await chrome.storage.local.get(null), await chrome.storage.session.get(null)]),
  );
  const kept = Object.entries(MARKERS)
    .filter(([, value]) => stored.includes(value) || stored.includes(value.replace(/[\s-]/g, '')))
    .map(([name]) => name);
  check(
    'No personal detail kept in extension storage',
    kept.length === 0,
    kept.length ? `found: ${kept.join(', ')}` : 'local and session storage checked',
  );
  await context.close();
}

// 2. Local only.
{
  const { context, seen } = await open('local');
  await visit(context, page(true));
  const gemini = seen.filter((s) => s.host === 'generativelanguage.googleapis.com');
  check(
    'In local-only mode Gemini is never asked',
    gemini.length === 0,
    `${gemini.length} requests`,
  );
  await context.close();
}

const failed = results.filter((r) => !r.ok);
const report = [
  '# Outgoing traffic check',
  '',
  `Run on ${new Date().toISOString().slice(0, 10)} with the built extension. Planted details: ${Object.keys(MARKERS).join(', ')}.`,
  '',
  '| Check | Result | Detail |',
  '|---|---|---|',
  ...results.map((r) => `| ${r.check} | ${r.ok ? 'pass' : 'FAIL'} | ${r.detail} |`),
  '',
].join('\n');
writeFileSync(new URL('../eval/egress-report.md', import.meta.url), report);
console.log(report);
process.exit(failed.length ? 1 : 0);
