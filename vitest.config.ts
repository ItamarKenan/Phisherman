import { defineConfig } from 'vitest/config';

// Kept separate from vite.config.ts so that unit tests do not load the extension plugin.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/unit/**/*.test.ts'],
  },
});
