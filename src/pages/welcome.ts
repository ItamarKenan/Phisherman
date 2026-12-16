import { CONSENT_VERSION, readSettings } from '../core/settings.ts';
import { fillPage } from './text.ts';

fillPage();

async function choose(choice: 'gemini' | 'local'): Promise<void> {
  const stored = await chrome.storage.local.get('settings');
  const settings = readSettings(stored.settings);
  settings.consent = { choice, version: CONSENT_VERSION, at: Date.now() };
  await chrome.storage.local.set({ settings });

  document.getElementById('consent')!.hidden = true;
  document.getElementById('done')!.hidden = false;
}

document.getElementById('gemini')!.addEventListener('click', () => void choose('gemini'));
document.getElementById('local')!.addEventListener('click', () => void choose('local'));
