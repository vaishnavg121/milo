import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/development',
  workers: 1,
  timeout: 120000,
  expect: { timeout: 15000 },
  reporter: [['list'], ['json', { outputFile: 'artifacts/local/development-results.json' }]],
  outputDir: 'artifacts/local/development-tests',
});
