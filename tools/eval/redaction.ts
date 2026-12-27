// Runs the redaction module on the personal-details corpus and writes, for each case,
// which details were removed and which harmless parts were kept. eval/metrics.py counts them.
//
//   npm run eval:redaction

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { checkPayload, redact, type User } from '../../src/core/redact.ts';

interface Case {
  id: string;
  lang: 'he' | 'en';
  type: string;
  user: User;
  text: string;
  expected: { tag: string; value: string }[];
  mustKeep?: string[];
}

const CORPUS = 'tests/fixtures/redaction/corpus.jsonl';
const OUT = 'eval/out';

// The same text after the module's own clean-up: no invisible characters, plain digits.
function plain(text: string): string {
  return text
    .normalize('NFKC')
    .replace(/[\u200b-\u200f\u202a-\u202e\u2060\u2066-\u2069\ufeff]/g, '')
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[\u06f0-\u06f9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .toLowerCase();
}

const cases = readFileSync(CORPUS, 'utf8')
  .split('\n')
  .filter((line) => line.trim() !== '')
  .map((line) => JSON.parse(line) as Case);

const lines = cases.map((c) => {
  const output = redact(c.text, c.user);
  const result = plain(output);
  return JSON.stringify({
    id: c.id,
    lang: c.lang,
    type: c.type,
    // A detail counts as found when its value is gone and a tag of its type took its place.
    found: c.expected.map((item) => ({
      tag: item.tag,
      removed: !result.includes(plain(item.value)),
      tagged: output.includes(`[${item.tag}`),
    })),
    kept: (c.mustKeep ?? []).map((part) => result.includes(plain(part))),
    guard: checkPayload(output, c.user),
  });
});

mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}/redaction.jsonl`, lines.join('\n') + '\n');
console.log(`${cases.length} cases`);
