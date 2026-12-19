import assert from "node:assert/strict"
import { test } from "node:test"
import * as core from "./index.ts"

test("the core entry point exposes the public API", () => {
  for (const name of [
    "URL_SCHEMA_VERSION",
    "defineFields",
    "parseQuery",
    "parseState",
    "serializeState",
    "runView",
    "buildChartModel",
    "buildBoard",
    "buildRoadmap",
    "defaultDashboard",
    "createViewStore",
    "createTranslator",
    "createHistoryAdapter",
    "validatePatch",
  ]) {
    assert.ok(name in core, name)
  }
})
