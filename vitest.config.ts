import { defineConfig } from "vitest/config"

export default defineConfig({
  // The alias shadcn components and the files that use them import from.
  resolve: { alias: { "@": import.meta.dirname } },
  test: {
    projects: [
      {
        test: { name: "model", include: ["src/model/**/*.test.ts"], environment: "node" },
      },
      // What the scripts compute before they run anything.
      {
        test: { name: "scripts", include: ["scripts/**/*.test.mjs"], environment: "node" },
      },
      {
        test: {
          name: "server",
          include: ["src/server/**/*.test.ts"],
          // Those of PostgreSQL alone run with `vitest.postgres.config.ts`.
          exclude: ["src/server/**/*.postgres.test.ts"],
          environment: "node",
          globalSetup: ["src/test/prisma-setup.ts"],
          // The files share one database, and each seeds its own rows.
          fileParallelism: false,
        },
      },
      {
        test: {
          name: "ui",
          include: ["src/{core,react}/**/*.test.{ts,tsx}"],
          environment: "jsdom",
          setupFiles: ["src/test/setup.ts"],
          // Tests that open several menus pass the default 5 s when the machine is busy.
          testTimeout: 20_000,
        },
      },
      // The documentation site: what it computes, then what it draws. Its pages are content.
      {
        extends: true,
        test: {
          name: "site",
          include: ["site/{lib,builder}/**/*.test.ts"],
          environment: "node",
        },
      },
      {
        extends: true,
        test: {
          name: "site-ui",
          include: ["site/ui/**/*.test.tsx"],
          environment: "jsdom",
          setupFiles: ["src/test/setup.ts"],
          testTimeout: 20_000,
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}", "site/{lib,builder,ui}/**/*.{ts,tsx}"],
      exclude: ["**/*.test.{ts,tsx}", "src/test/**"],
      reporter: ["text"],
      thresholds: { lines: 100, branches: 100, functions: 100, statements: 100 },
    },
  },
})
