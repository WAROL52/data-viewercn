import { defineConfig } from "vitest/config"

export default defineConfig({
  // The alias shadcn components and the files that use them import from.
  resolve: { alias: { "@": import.meta.dirname } },
  test: {
    projects: [
      {
        test: { name: "model", include: ["src/model/**/*.test.ts"], environment: "node" },
      },
      {
        test: {
          name: "server",
          include: ["src/server/**/*.test.ts"],
          environment: "node",
          globalSetup: ["src/test/prisma-setup.ts"],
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
    ],
    coverage: {
      provider: "v8",
      include: ["src/**/*.{ts,tsx}"],
      exclude: ["src/**/*.test.{ts,tsx}", "src/test/**"],
      reporter: ["text"],
      thresholds: { lines: 100, branches: 100, functions: 100, statements: 100 },
    },
  },
})
