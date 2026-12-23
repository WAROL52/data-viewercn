import assert from "node:assert/strict"
import { test } from "vitest"
import { latestManifest, latestRef, summary } from "./versions.mjs"

test("what is watched asks for its latest version, the rest keeps its own", () => {
  const manifest = {
    name: "app",
    dependencies: {
      next: "^16.0.0",
      zod: "4.0.0",
      "@ui-sdk/core": "0.1.0-beta.26",
      cn: "^0.5.2",
      "@acme/ui": "workspace:*",
    },
    devDependencies: {
      prisma: "7.10.1",
      "@prisma/client": "7.10.1",
      hono: "4.13.26",
      hono5: "npm:hono@5.0.3",
      typescript: "5.9.2",
    },
  }
  assert.deepEqual(latestManifest(manifest), {
    name: "app",
    dependencies: {
      next: "latest",
      zod: "latest",
      "@ui-sdk/core": "latest",
      cn: "^0.5.2",
      "@acme/ui": "workspace:*",
    },
    devDependencies: {
      prisma: "latest",
      "@prisma/client": "latest",
      hono: "4.13.26",
      hono5: "npm:hono@latest",
      typescript: "5.9.2",
    },
  })
  assert.equal(manifest.dependencies.next, "^16.0.0")
})

test("a package given a version takes it in place of its latest", () => {
  const manifest = { devDependencies: { prisma: "7.0.0", zod: "4.0.0" } }
  assert.deepEqual(latestManifest(manifest, { prisma: "7.10.1" }), {
    devDependencies: { prisma: "7.10.1", zod: "latest" },
  })
})

test("a manifest without dependencies stays as it is", () => {
  assert.deepEqual(latestManifest({ name: "acme" }), { name: "acme" })
})

test("a dependency of a registry item is asked for the same way", () => {
  assert.equal(latestRef("@ui-sdk/react@0.1.0-beta.26"), "@ui-sdk/react@latest")
  assert.equal(latestRef("echarts@6.1.0"), "echarts@latest")
  assert.equal(latestRef("zod"), "zod@latest")
  assert.equal(latestRef("lucide-react"), "lucide-react")
})

test("the summary says which step failed, and with which versions", () => {
  const text = summary(
    [
      ["check", true],
      ["test:monorepo", false],
    ],
    new Map([["zod", ["4.6.7"]]]),
    ["A note."],
  )
  assert.match(text, /\| check \| passed \|/)
  assert.match(text, /\| test:monorepo \| \*\*failed\*\* \|/)
  assert.match(text, /\| zod \| 4\.6\.7 \|/)
  assert.match(text, /^A note\.$/m)
})
