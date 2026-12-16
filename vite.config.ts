import { crx } from '@crxjs/vite-plugin';
import { defineConfig } from 'vite';
import manifest from './manifest.config.ts';

export default defineConfig({
  plugins: [crx({ manifest })],
  build: {
    target: 'chrome120',
    sourcemap: false,
    emptyOutDir: true,
    // The welcome page is not named in the manifest, so it is listed here.
    rolldownOptions: { input: { welcome: 'src/pages/welcome.html' } },
  },
});
