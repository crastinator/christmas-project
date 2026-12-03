import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: '/christmas-project/',
  build: {
    target: 'es2022',
    sourcemap: true,
    // three.js alone is ~550 kB minified (~140 kB gzip); the real budget is in docs/PLAN.md §9.
    chunkSizeWarningLimit: 800,
  },
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    environment: 'node',
  },
});
