import assert from "node:assert/strict"
import { test } from "node:test"
import { type StandardSchema, validatePatch } from "./validate.ts"

const schema: StandardSchema<{ points: number }> = {
  "~standard": {
    version: 1,
    vendor: "test",
    validate: (v) => {
      const value = v as { points?: unknown }
      if (typeof value.points === "number") return { value: { points: value.points } }
      return {
        issues: [
          { message: "Expected number", path: ["points"] },
          { message: "Bad", path: [{ key: "a" }, "b"] },
          { message: "Root" },
          { message: "Empty", path: [] },
        ],
      }
    },
  },
}

test("validatePatch merges the patch into the item", async () => {
  assert.deepEqual(await validatePatch(schema, { points: "x" }, { points: 3 }), {
    ok: true,
    value: { points: 3 },
  })
  assert.deepEqual(await validatePatch(schema, { points: 1 }, {}), {
    ok: true,
    value: { points: 1 },
  })
})

test("validatePatch reports issues with their path", async () => {
  assert.deepEqual(await validatePatch(schema, { points: 1 }, { points: "no" }), {
    ok: false,
    issues: ["points: Expected number", "a.b: Bad", "Root", "Empty"],
  })
})
