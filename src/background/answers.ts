// Model answers are kept for 30 days by a hash of what was sent, so opening the same message
// again does not call the model again. Only the answer is kept, never the message text.

import { PROMPT_VERSION } from '../core/llm/prompt.ts';
import type { LlmAnswer } from '../core/types.ts';

const KEY = 'answers';
const KEEP_FOR = 30 * 24 * 60 * 60 * 1000;

type Saved = Record<string, { answer: LlmAnswer; at: number }>;

export async function payloadHash(model: string, payload: string): Promise<string> {
  const data = new TextEncoder().encode(model + PROMPT_VERSION + payload);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function load(): Promise<Saved> {
  const stored = await chrome.storage.local.get(KEY);
  return (stored[KEY] as Saved | undefined) ?? {};
}

export async function savedAnswer(hash: string): Promise<LlmAnswer | null> {
  const entry = (await load())[hash];
  return entry && Date.now() - entry.at < KEEP_FOR ? entry.answer : null;
}

export async function saveAnswer(hash: string, answer: LlmAnswer): Promise<void> {
  const saved = await load();
  const now = Date.now();
  for (const [key, entry] of Object.entries(saved)) {
    if (now - entry.at >= KEEP_FOR) delete saved[key];
  }
  // Quotes come from the message, so they are not kept.
  saved[hash] = { answer: { ...answer, evidence: [] }, at: now };
  await chrome.storage.local.set({ [KEY]: saved });
}
