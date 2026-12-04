import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  // Every worker renders WebGL in software; more than 4 starve the real-time waits on big CPUs.
  // CI keeps Playwright's default (half the runner's cores).
  ...(process.env.CI ? {} : { workers: 4 }),
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: 'http://localhost:4173/christmas-project/',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: /mobile\.spec/ },
    // Phones: touch controls and the compact layout (CLAUDE.md: the game must work on both).
    { name: 'mobile', use: { ...devices['Pixel 7'] }, testMatch: /mobile\.spec/ },
  ],
  webServer: {
    command: 'pnpm preview',
    url: 'http://localhost:4173/christmas-project/',
    reuseExistingServer: !process.env.CI,
  },
});
