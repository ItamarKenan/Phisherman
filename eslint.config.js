import js from '@eslint/js';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Message content and model output must never be parsed as HTML or executed. */
const unsafeCode = [
  {
    selector: 'MemberExpression[property.name=/^(innerHTML|outerHTML)$/]',
    message: 'Use textContent. Message and model text must never be parsed as HTML.',
  },
  {
    selector: 'CallExpression[callee.property.name="insertAdjacentHTML"]',
    message: 'Use textContent. Message and model text must never be parsed as HTML.',
  },
  {
    selector:
      'CallExpression[callee.object.name="document"][callee.property.name=/^(write|writeln)$/]',
    message: 'document.write is forbidden.',
  },
  { selector: 'NewExpression[callee.name="DOMParser"]', message: 'DOMParser is forbidden.' },
  { selector: 'CallExpression[callee.name="eval"]', message: 'eval is forbidden.' },
  { selector: 'NewExpression[callee.name="Function"]', message: 'new Function is forbidden.' },
];

/** Only the Gemini and RDAP clients in the service worker may open network connections. */
const network = [
  {
    selector: 'CallExpression[callee.name="fetch"]',
    message: 'Network calls are allowed only in src/background/gemini and src/background/rdap.',
  },
  {
    selector: 'NewExpression[callee.name=/^(XMLHttpRequest|WebSocket|EventSource)$/]',
    message: 'Network calls are allowed only in src/background/gemini and src/background/rdap.',
  },
  {
    selector: 'CallExpression[callee.property.name="sendBeacon"]',
    message: 'Network calls are allowed only in src/background/gemini and src/background/rdap.',
  },
];

export default tseslint.config(
  { ignores: ['dist/**', 'node_modules/**', 'coverage/**', 'build-work-plan.js'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['src/**/*.ts', 'src/**/*.tsx'],
    languageOptions: { globals: { ...globals.browser, chrome: 'readonly' } },
    rules: {
      'no-restricted-syntax': ['error', ...unsafeCode, ...network],
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['src/background/gemini/**/*.ts', 'src/background/rdap/**/*.ts'],
    rules: { 'no-restricted-syntax': ['error', ...unsafeCode] },
  },
  {
    // The core engine is pure: no DOM, no chrome.*, no imports from the other layers.
    // This is what lets the same code run in the evaluation command-line tool.
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-globals': [
        'error',
        { name: 'document', message: 'src/core must not touch the DOM.' },
        { name: 'window', message: 'src/core must not touch the DOM.' },
        { name: 'chrome', message: 'src/core must not use chrome.* APIs.' },
      ],
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/content/**', '**/background/**', '**/pages/**'],
              message: 'src/core must not import from the other layers.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['src/content/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/background/**'],
              message: 'The content script must not import service-worker code.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['tools/**/*.mjs', '*.config.js', '*.config.ts'],
    languageOptions: { globals: { ...globals.node } },
  },
);
