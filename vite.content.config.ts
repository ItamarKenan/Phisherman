import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig, type Plugin } from 'vite';
import { MAIL_MATCH_PATTERNS } from './src/core/config/hosts.ts';

const CONTENT_FILE = 'content.js';

/**
 * Adds the content script to the manifest that the main build wrote to dist/.
 * Runs after this build has written content.js.
 */
function addContentScriptToManifest(): Plugin {
  return {
    name: 'phisherman-content-manifest',
    apply: 'build',
    closeBundle() {
      const manifestPath = resolve(import.meta.dirname, 'dist/manifest.json');
      const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Record<string, unknown>;
      manifest['content_scripts'] = [
        {
          matches: [...MAIL_MATCH_PATTERNS],
          js: [CONTENT_FILE],
          run_at: 'document_idle',
          all_frames: false,
        },
      ];
      writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
    },
  };
}

/**
 * Second build step: the content script as a single self-contained file.
 *
 * It shares no chunk with the service worker, so nothing the service worker holds (the API key
 * in particular) can end up in code that runs inside the mail page, and the mail page is given
 * no access to any extension file.
 */
export default defineConfig({
  plugins: [addContentScriptToManifest()],
  publicDir: false,
  define: { 'process.env.NODE_ENV': JSON.stringify('production') },
  build: {
    target: 'chrome120',
    outDir: 'dist',
    emptyOutDir: false,
    sourcemap: false,
    copyPublicDir: false,
    lib: {
      entry: resolve(import.meta.dirname, 'src/content/main.ts'),
      formats: ['iife'],
      name: 'PhishermanContent',
      fileName: () => CONTENT_FILE,
    },
  },
});
