// Sends the cleaned payload to Gemini and returns its checked answer.
// The key goes in a header only, never in the address.

import { requestBody } from '../../core/llm/prompt.ts';
import { readAnswer, type Outcome } from '../../core/llm/validate.ts';
import { API_KEY, FALLBACK_MODEL, MODEL } from './key.ts';

const TIME_LIMIT = 8000;

// After some failures we stop calling for a while instead of making every message wait.
let pausedUntil = 0;
let networkFailures = 0;

export function geminiPaused(): boolean {
  return Date.now() < pausedUntil || API_KEY === '';
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

async function post(model: string, body: string, signal: AbortSignal): Promise<Response> {
  return fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-goog-api-key': API_KEY },
    body,
    signal,
    credentials: 'omit',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
  });
}

export async function analyzeWording(
  payload: string,
  sent: { subject: string; body: string },
): Promise<Outcome> {
  const failed = (status: Outcome['status']): Outcome => ({ status, answer: null });
  const started = Date.now();
  const signal = AbortSignal.timeout(TIME_LIMIT);
  const body = requestBody(payload);
  let model = MODEL;

  for (let attempt = 0; attempt < 3; attempt++) {
    let response: Response;
    try {
      response = await post(model, body, signal);
    } catch {
      response = new Response(null, { status: 599 }); // timeout or no network
    }

    if (response.ok) {
      networkFailures = 0;
      try {
        return readAnswer(await response.json(), sent);
      } catch {
        return failed('failed_invalid');
      }
    }

    const status = response.status;
    if (status === 429) {
      const wait = Number(response.headers.get('Retry-After')) || 60;
      pausedUntil = Date.now() + wait * 1000;
      return failed('failed_quota');
    }
    if (status === 401 || status === 403) {
      pausedUntil = Infinity; // the key is wrong or was revoked; stop until the worker restarts
      return failed('failed_auth');
    }
    if (status === 404 && model !== FALLBACK_MODEL) {
      model = FALLBACK_MODEL;
      continue;
    }
    if (status < 500) return failed('failed_invalid');

    // Network error or a server error: one more try if there is time left.
    if (attempt === 0 && Date.now() - started < TIME_LIMIT - 3000) {
      await sleep(400 + Math.random() * 400);
      continue;
    }
    break;
  }

  networkFailures++;
  if (networkFailures >= 3) {
    pausedUntil = Date.now() + 2 * 60 * 1000;
    networkFailures = 0;
  }
  return failed('failed_network');
}
