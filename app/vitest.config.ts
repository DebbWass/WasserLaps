import { defineConfig } from 'vitest/config'

// Unit tests: decoder, metrics, components. Security rules tests have their own config
// (vitest.rules.config.ts) because they need the Firebase emulators.
export default defineConfig({
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
  },
})
