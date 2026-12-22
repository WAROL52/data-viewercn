import { defineConfig } from "vitest/config"

// The suites of the adapter again, on PostgreSQL (`pnpm run test:postgres`; ADR 0014).
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "postgres",
          include: ["src/server/**/*.test.ts"],
          environment: "node",
          globalSetup: ["src/test/postgres-setup.ts"],
          // The files share one database, and each seeds its own rows.
          fileParallelism: false,
          testTimeout: 20_000,
          hookTimeout: 60_000,
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["src/server/**/*.ts"],
      exclude: ["**/*.test.ts"],
      reporter: ["text"],
      reportsDirectory: "coverage/postgres",
      thresholds: { lines: 100, branches: 100, functions: 100, statements: 100 },
    },
  },
})
