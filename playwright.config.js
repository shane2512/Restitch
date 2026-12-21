import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './browser',
  use: { baseURL: 'http://localhost:4173' },
  webServer: { command: 'npm run dev -- --port 4173 --strictPort', url: 'http://localhost:4173' },
});
