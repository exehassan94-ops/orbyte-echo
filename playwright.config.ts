import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests',
  testMatch: '**/*.spec.ts',
  workers: 1,
  forbidOnly: true,
  retries: 0,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:3000',
    trace: 'retain-on-failure',
    permissions: ['microphone'],
    launchOptions: {
      args: [
        '--disable-webgl',
        '--use-fake-ui-for-media-stream',
        '--use-fake-device-for-media-stream',
      ],
    },
  },
  webServer: [
    {
      command:
        process.env.ORBYTE_ECHO_BROWSER_STACK === 'compose'
          ? 'node --env-file-if-exists=.env apps/api/dist/main.js'
          : 'node tests/standalone.mjs',
      url: 'http://127.0.0.1:4000/health/live',
      env: { ORBYTE_ECHO_API_ORIGIN: 'http://127.0.0.1:4000' },
    },
    {
      command: 'pnpm --filter @orbyte-echo/web start',
      url: 'http://127.0.0.1:3000',
      timeout: 90000,
    },
  ],
});
