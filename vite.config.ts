import { crx } from '@crxjs/vite-plugin';
import { defineConfig } from 'vite';
import manifest from './manifest.config.ts';

export default defineConfig({
  plugins: [crx({ manifest })],
  build: {
    target: 'chrome120',
    sourcemap: false,
    emptyOutDir: true,
    // These pages are not named in the manifest, so they are listed here.
    rolldownOptions: {
      input: { welcome: 'src/pages/welcome.html', dashboard: 'src/pages/dashboard.html' },
    },
  },
});
