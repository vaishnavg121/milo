import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/desktop',
  globalSetup: './tests/support/startMenu.ts',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  reporter: [['list'], ['json', { outputFile: 'artifacts/local/desktop-results.json' }]],
  outputDir: 'artifacts/local/test-results',
});
