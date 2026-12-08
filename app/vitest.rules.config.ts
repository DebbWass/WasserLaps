import { defineConfig } from 'vitest/config'

// Security rules tests (AC-007). Run through `npm run test:rules`, which starts the
// Firestore and Storage emulators first.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['rules-tests/**/*.test.ts'],
    testTimeout: 20000,
    hookTimeout: 60000, // the first run after a restart waits for the emulators to warm up
    fileParallelism: false,
  },
})
