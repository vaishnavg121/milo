import { defineConfig } from '@playwright/test';
// These journeys start the packaged app too: reading files and pictures, turning speech into words and text into speech, depend on what is in the package.
process.env.MILO_JOURNEYS_PACKAGED = '1';
export default defineConfig({
  testDir: 'tests',
  testMatch: ['packaged/**/*.spec.ts', 'desktop/files.spec.ts', 'desktop/skills.spec.ts', 'desktop/voice.spec.ts', 'desktop/media.spec.ts', 'desktop/videos.spec.ts'],
  globalSetup: './tests/support/startMenu.ts',
  workers: 1,
  timeout: 60000,
  expect: { timeout: 10000 },
  reporter: [['list'], ['json', { outputFile: 'artifacts/local/packaged-results.json' }]],
  outputDir: 'artifacts/local/packaged-tests',
});
