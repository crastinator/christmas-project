import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const MODELS = new URL('./public/models/', import.meta.url);

/** Changes with any model, so that a browser never pairs new code with an old cached file. */
function modelsVersion(): string {
  const hash = createHash('sha256');
  for (const file of readdirSync(MODELS).sort()) hash.update(readFileSync(new URL(file, MODELS)));
  return hash.digest('hex').slice(0, 10);
}

export default defineConfig({
  base: '/christmas-project/',
  define: { __MODELS_VERSION__: JSON.stringify(modelsVersion()) },
  // Lets two checkouts test side by side; playwright.config.ts reads the same variable.
  preview: {
    port: Number(process.env.PREVIEW_PORT || 4173),
    strictPort: true,
  },
  build: {
    target: 'es2022',
    sourcemap: true,
    // three.js alone is ~550 kB minified (~140 kB gzip); the real budget is in docs/PLAN.md §9.
    chunkSizeWarningLimit: 800,
    rolldownOptions: {
      output: {
        // Libraries in their own chunks: cached across releases and under the size warning.
        codeSplitting: {
          groups: [
            { name: 'three', test: /node_modules[\\/]\.pnpm[\\/]three@/ },
            { name: 'postprocessing', test: /node_modules[\\/]\.pnpm[\\/]postprocessing@/ },
            { name: 'vendor', test: /node_modules/ },
          ],
        },
      },
    },
  },
  test: {
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
    environment: 'node',
    // Seed sweeps (hundreds of generated worlds) take ~5 s on a GitHub runner; the 5 s default
    // made them flaky between identical runs.
    testTimeout: 30_000,
  },
});
