import { defineConfig } from 'vitest/config';

/**
 * Unit and integration tests in one run with one coverage report. Adapters and queries are tested
 * against the real database, not with mocks, so unit tests alone would count them as untested.
 * Needs the migrated databases of `npm run test:integration`.
 */
export default defineConfig({
  test: {
    projects: [
      { extends: './vitest.config.ts', test: { name: 'unit' } },
      {
        extends: './vitest.integration.config.ts',
        // Its own group: these files share one database and run alone, after the unit tests.
        test: { name: 'integration', sequence: { groupOrder: 1 } },
      },
    ],

    coverage: {
      provider: 'v8',

      // Measure coverage for all TypeScript and TSX source files under src.
      include: ['src/**/*.{ts,tsx}'],

      // Type declarations contain no executable code and should not affect coverage.
      exclude: ['**/*.d.ts'],

      // Print a concise terminal summary and generate machine-readable summary data.
      reporter: ['text-summary', 'json-summary'],

      thresholds: {
        // Require at least 80% overall coverage for every metric.
        // The coverage command fails if any of these thresholds is not met.
        statements: 80,
        branches: 80,
        functions: 80,
        lines: 80,

        // The shared library has a stricter requirement: 100% coverage.
        // Keep this threshold to prevent regressions in core, reusable functionality.
        'src/lib/**': {
          statements: 100,
          branches: 100,
          functions: 100,
          lines: 100,
        },
      },
    },
  },
});
