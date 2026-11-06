import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests/packaged',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  reporter: [['list'], ['json', { outputFile: 'artifacts/local/packaged-results.json' }]],
  outputDir: 'artifacts/local/packaged-tests',
});
