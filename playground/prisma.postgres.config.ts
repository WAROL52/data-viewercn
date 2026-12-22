import { defineConfig } from "prisma/config"

// The tests of the adapter give the database (`scripts/test-postgres.mjs`); generating the client
// needs none.
export default defineConfig({
  schema: "prisma/postgres/schema.prisma",
  datasource: {
    url: process.env.TEST_DATABASE_URL ?? "postgresql://postgres:postgres@127.0.0.1:54329/postgres",
  },
})
