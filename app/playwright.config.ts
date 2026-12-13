import { defineConfig, devices } from '@playwright/test'

// End-to-end tests in a real browser against the local Firebase emulators.
// Run through `npm run test:e2e`, which starts the emulators first. Uses the Edge already
// installed on Windows (NFR-005); PW_CHANNEL=chrome switches to Chrome.
const PORT = 5174

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  // The local Firestore emulator drops its live connections with ten browsers at once
  // (seen 2026-12-13, INC-3); four keep the run steady and still quick.
  workers: 4,
  // The first page of a cold dev server can take a few seconds while Vite compiles it.
  expect: { timeout: 10_000 },
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    channel: process.env.PW_CHANNEL || 'msedge',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'pc', use: { ...devices['Desktop Edge'], channel: process.env.PW_CHANNEL || 'msedge' } },
    { name: 'phone', use: { ...devices['Pixel 7'], channel: process.env.PW_CHANNEL || 'msedge' } },
  ],
  webServer: {
    // --bypass-lock: the tests' own server (emulators, port 5174) may run beside the owner's
    // `npm run dev` on the real project.
    command: `npx vite --port ${PORT} --strictPort --host 127.0.0.1 --bypass-lock`,
    url: `http://127.0.0.1:${PORT}`,
    reuseExistingServer: false,
    env: { VITE_USE_EMULATORS: 'true', VITE_FIREBASE_PROJECT_ID: 'demo-wasserlaps' },
  },
})
