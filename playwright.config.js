import { defineConfig } from '@playwright/test';

const local = 'http://localhost:4173';
const configured = 'http://localhost:4174';
const proofProgram = '527WzSew41ubMfrxxpP8WdzVR6j7LJnjfHgMeF2M8vY';
const fixtures = /(?:session-lobby|session-proof|room-artwork)\.spec\.js$/;

export default defineConfig({
  testDir: './browser',
  use: { channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
  projects: [
    { name:'local', testIgnore:fixtures, use:{baseURL:local} },
    { name:'room-fixtures', testMatch:fixtures, use:{baseURL:configured} },
  ],
  webServer: [
    { command:'npm run dev -- --port 4173 --strictPort', url:local, reuseExistingServer:true },
    {
      command:'npm run build -- --outDir target/browser-fixtures && npm run preview -- --outDir target/browser-fixtures --port 4174 --strictPort',
      url:configured,
      env:{VITE_PROGRAM_ID:proofProgram, VITE_SESSION_PROGRAM_ID:proofProgram, VITE_ARTWORK_PROGRAM_ID:proofProgram},
    },
  ],
});
