import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './browser',
  use: { baseURL: 'http://localhost:4173', channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
  webServer: { command: 'npm run dev -- --port 4173 --strictPort', url: 'http://localhost:4173' },
});
