import { geminiAllowed, readSettings, type Settings } from '../core/settings.ts';
import { fillPage, text } from './text.ts';

fillPage();

const checkbox = (id: string) => document.getElementById(id) as HTMLInputElement;
const status = document.getElementById('status')!;
const withdraw = document.getElementById('withdraw')!;

async function load(): Promise<Settings> {
  const stored = await chrome.storage.local.get('settings');
  return readSettings(stored.settings);
}

async function save(change: (settings: Settings) => void): Promise<void> {
  const settings = await load();
  change(settings);
  await chrome.storage.local.set({ settings });
  show(settings);
}

function show(settings: Settings): void {
  checkbox('enabled').checked = settings.enabled;
  checkbox('gmail').checked = settings.gmail;
  checkbox('outlook').checked = settings.outlook;
  checkbox('gmail').disabled = !settings.enabled;
  checkbox('outlook').disabled = !settings.enabled;

  for (const radio of document.querySelectorAll<HTMLInputElement>('[name=sensitivity]')) {
    radio.checked = radio.value === settings.sensitivity;
  }

  if (geminiAllowed(settings)) status.textContent = text('statusGemini');
  else if (settings.consent) status.textContent = text('statusLocal');
  else status.textContent = text('statusNone');
  withdraw.hidden = !geminiAllowed(settings);
}

for (const id of ['enabled', 'gmail', 'outlook'] as const) {
  checkbox(id).addEventListener('change', () => {
    void save((settings) => {
      settings[id] = checkbox(id).checked;
    });
  });
}

for (const radio of document.querySelectorAll<HTMLInputElement>('[name=sensitivity]')) {
  radio.addEventListener('change', () => {
    void save((settings) => {
      settings.sensitivity = radio.value === 'strict' ? 'strict' : 'balanced';
    });
  });
}

// Takes effect at once: the service worker reads the settings for every message.
withdraw.addEventListener('click', () => {
  void chrome.storage.local.remove('answers');
  void save((settings) => {
    settings.consent = { choice: 'local', version: settings.consent?.version ?? 0, at: Date.now() };
  });
});

document.getElementById('delete')!.addEventListener('click', () => {
  if (!confirm(text('deleteConfirm'))) return;
  const saved = ['senders', 'trust', 'links', 'rdap', 'answers', 'accounts', 'rowLog', 'records'];
  void chrome.storage.local.remove(saved).then(() => {
    document.getElementById('deleted')!.hidden = false;
  });
});

document.getElementById('version')!.textContent = chrome.runtime.getManifest().version;

void load().then(show);
