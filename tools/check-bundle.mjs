// Checks the built extension in dist/. Run after `vite build`; exits non-zero on any violation.
//
//  1. The manifest declares exactly the permissions and hosts on the allow-list below.
//  2. The API key (from .env.local, when one is set) appears only in service-worker code and never
//     in a file the content script or the extension pages load.
//  3. Content-script and extension-page code contain no reference to the Gemini endpoint,
//     its key header or the domain-age service.
//  4. Bundle sizes stay within budget.
//
// The allow-lists are written out here on purpose, not imported from the source: widening what
// the extension may touch then needs a second, deliberate edit in this file.

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, posix, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'dist');

const ALLOWED = {
  permissions: ['alarms', 'storage'],
  host_permissions: ['https://generativelanguage.googleapis.com/*', 'https://rdap.org/*'],
  content_script_matches: [
    'https://mail.google.com/*',
    'https://outlook.cloud.microsoft/*',
    'https://outlook.live.com/*',
    'https://outlook.office.com/*',
    'https://outlook.office365.com/*',
  ],
};
const FORBIDDEN_MANIFEST_KEYS = [
  'optional_permissions',
  'optional_host_permissions',
  'externally_connectable',
  'web_accessible_resources',
  'oauth2',
  'key',
];
const FORBIDDEN_IN_CONTENT = ['x-goog-api-key', 'generativelanguage', 'rdap.org'];
const SIZE_BUDGET = { content: 150 * 1024, worker: 600 * 1024 };

const problems = [];
const fail = (message) => problems.push(message);

if (!existsSync(join(dist, 'manifest.json'))) {
  console.error('check-bundle: dist/manifest.json not found. Run `npm run build` first.');
  process.exit(1);
}

const manifest = JSON.parse(readFileSync(join(dist, 'manifest.json'), 'utf8'));

// ---- 1. manifest allow-list -------------------------------------------------------------------

const sameSet = (actual, expected) =>
  JSON.stringify([...(actual ?? [])].sort()) === JSON.stringify([...expected].sort());

if (manifest.manifest_version !== 3) fail('manifest_version must be 3');
if (!sameSet(manifest.permissions, ALLOWED.permissions)) {
  fail(
    `permissions are ${JSON.stringify(manifest.permissions)}, expected ${JSON.stringify(ALLOWED.permissions)}`,
  );
}
if (!sameSet(manifest.host_permissions, ALLOWED.host_permissions)) {
  fail(
    `host_permissions are ${JSON.stringify(manifest.host_permissions)}, expected ${JSON.stringify(ALLOWED.host_permissions)}`,
  );
}
for (const key of FORBIDDEN_MANIFEST_KEYS) {
  if (key in manifest) fail(`manifest must not declare "${key}"`);
}
const contentScripts = manifest.content_scripts ?? [];
for (const script of contentScripts) {
  if (!sameSet(script.matches, ALLOWED.content_script_matches)) {
    fail(`content script matches are ${JSON.stringify(script.matches)}`);
  }
  if (script.all_frames) fail('content scripts must not run in all frames');
}

// ---- file graph -------------------------------------------------------------------------------

function listFiles(dir) {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    return statSync(full).isDirectory() ? listFiles(full) : [full];
  });
}

/** Follows static and dynamic imports from the given entry files; returns every file reached. */
function reachable(entries) {
  const seen = new Set();
  const queue = entries.map((entry) => join(dist, entry));
  while (queue.length > 0) {
    const file = queue.pop();
    if (seen.has(file) || !existsSync(file)) continue;
    seen.add(file);
    const source = readFileSync(file, 'utf8');
    const specifiers = [
      ...source.matchAll(/(?:\bfrom|\bimport)\s*\(?\s*["']([^"']+\.js)["']/g),
      ...source.matchAll(/getURL\(\s*["']([^"']+\.js)["']/g),
    ].map((match) => match[1]);
    for (const specifier of specifiers) {
      const target = specifier.startsWith('.')
        ? resolve(dirname(file), specifier)
        : join(dist, specifier.replace(/^\//, ''));
      queue.push(target);
    }
  }
  return seen;
}

const workerEntry = manifest.background?.service_worker;
if (!workerEntry) fail('manifest has no background service worker');
const workerFiles = workerEntry ? reachable([workerEntry]) : new Set();
const contentFiles = reachable(contentScripts.flatMap((script) => script.js ?? []));

const allJs = listFiles(dist).filter((file) => file.endsWith('.js'));
const rel = (file) => posix.normalize(relative(dist, file).split('\\').join('/'));
// Scripts loaded by the extension's own pages (welcome, options).
const pageEntries = listFiles(dist)
  .filter((file) => file.endsWith('.html'))
  .flatMap((file) =>
    [...readFileSync(file, 'utf8').matchAll(/<script[^>]+src="([^"]+\.js)"/g)].map((m) =>
      m[1].startsWith('/') ? m[1].slice(1) : rel(resolve(dirname(file), m[1])),
    ),
  );
const pageFiles = reachable(pageEntries);
if (pageEntries.length === 0) fail('no scripts found for the extension pages');

// ---- 2. API key isolation ---------------------------------------------------------------------

function readKey() {
  const envFile = join(root, '.env.local');
  if (!existsSync(envFile)) return null;
  const line = readFileSync(envFile, 'utf8')
    .split('\n')
    .find((entry) => entry.startsWith('VITE_GEMINI_API_KEY='));
  const value = line
    ?.slice('VITE_GEMINI_API_KEY='.length)
    .trim()
    .replace(/^["']|["']$/g, '');
  return value ? value : null;
}

const apiKey = readKey();
if (apiKey) {
  for (const file of listFiles(dist)) {
    if (!readFileSync(file, 'utf8').includes(apiKey)) continue;
    if (contentFiles.has(file)) fail(`API key found in content-script code: ${rel(file)}`);
    else if (pageFiles.has(file)) fail(`API key found in extension-page code: ${rel(file)}`);
    else if (!workerFiles.has(file)) fail(`API key found outside the service worker: ${rel(file)}`);
  }
}

// ---- 3. content-script and page code stay away from the network endpoints --------------------

for (const file of [...contentFiles, ...pageFiles]) {
  const source = readFileSync(file, 'utf8');
  for (const needle of FORBIDDEN_IN_CONTENT) {
    if (source.includes(needle)) fail(`content or page code references "${needle}": ${rel(file)}`);
  }
}

// ---- 4. sizes ---------------------------------------------------------------------------------

const totalSize = (files) => [...files].reduce((sum, file) => sum + statSync(file).size, 0);
const contentSize = totalSize(contentFiles);
const workerSize = totalSize(workerFiles);
if (contentSize > SIZE_BUDGET.content) {
  fail(`content-script code is ${contentSize} bytes, over the ${SIZE_BUDGET.content} byte budget`);
}
if (workerSize > SIZE_BUDGET.worker) {
  fail(`service-worker code is ${workerSize} bytes, over the ${SIZE_BUDGET.worker} byte budget`);
}

// ---- report -----------------------------------------------------------------------------------

const kb = (bytes) => `${(bytes / 1024).toFixed(1)} kB`;
console.log(`check-bundle: ${allJs.length} script files in dist`);
console.log(`  content script: ${contentFiles.size} file(s), ${kb(contentSize)}`);
console.log(`  extension pages: ${pageFiles.size} file(s)`);
console.log(`  service worker: ${workerFiles.size} file(s), ${kb(workerSize)}`);
console.log(
  `  API key check:  ${apiKey ? 'key present in .env.local, isolation verified' : 'no key configured, skipped'}`,
);

if (problems.length > 0) {
  console.error(`\ncheck-bundle: ${problems.length} problem(s):`);
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}
console.log('check-bundle: OK');
