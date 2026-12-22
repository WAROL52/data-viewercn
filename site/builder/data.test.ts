import { describe, expect, it } from "vitest"
import type { Fields } from "../../src/model/fields"
import {
  addField,
  type BuilderData,
  moveField,
  parseSample,
  previewItems,
  readData,
  removeField,
  renameField,
  todayOf,
  updateField,
} from "./data"
import { INITIAL, projectFields, restore, serialize, setData, setStart, startOf } from "./state"

const data: BuilderData = {
  fields: {
    name: { type: "text", label: "Name" },
    kind: { type: "select", options: [{ value: "a", color: "red" }] },
  },
  sample: [{ id: 1, name: "A", kind: "a" }],
}

describe("readData", () => {
  it("keeps what is well formed", () => {
    expect(readData(structuredClone(data))).toEqual(data)
  })

  it("is nothing without one field to show", () => {
    for (const bad of [null, 1, {}, { fields: {} }, { fields: { id: { type: "text" } } }])
      expect(readData(bad)).toBeUndefined()
  })

  it("drops keys, types, colors and values that must not pass", () => {
    const read = readData({
      fields: {
        ok: { type: "select", options: [{ value: "a", color: "url(x)" }, { value: 2 }], extra: 1 },
        constructor: { type: "text" },
        bad: { type: "color" },
        "": { type: "text" },
      },
      sample: [{ id: 1, ok: "a", other: 1 }, { id: 1, ok: { deep: true } }, "no"],
    })
    expect(read).toEqual({
      fields: { ok: { type: "select", options: [{ value: "a" }] } },
      sample: [{ id: 1, ok: "a" }, { id: 2 }],
    })
  })
})

describe("parseSample", () => {
  it("infers the fields of a list, or of the list inside an object", () => {
    for (const text of ['[{"title":"A","n":1}]', '{"total":1,"items":[{"title":"A","n":1}]}']) {
      const read = parseSample(text)
      expect(read?.fields).toEqual({
        title: { type: "text", label: "Title" },
        n: { type: "number", label: "N" },
      })
      expect(read?.sample).toEqual([{ id: 1, title: "A", n: 1 }])
    }
  })

  it("keeps a sample of a long list", () => {
    const long = JSON.stringify(Array.from({ length: 500 }, (_, id) => ({ id, title: "t" })))
    expect(parseSample(long)?.sample).toHaveLength(100)
  })

  it("says nothing of what isn't a list of items", () => {
    for (const text of ["", "{", "3", "[]", "[1,2]", '{"a":1}', '[{"id":1}]'])
      expect(parseSample(text)).toBeUndefined()
  })
})

describe("editing fields", () => {
  const keys = (d: BuilderData) => Object.keys(d.fields)

  it("adds, moves and removes, but never the last one", () => {
    const added = addField(addField(data))
    expect(keys(added)).toEqual(["name", "kind", "field", "field2"])
    expect(keys(moveField(added, "kind", -1))).toEqual(["kind", "name", "field", "field2"])
    expect(moveField(added, "name", -1)).toBe(added)
    expect(moveField(added, "nope", 1)).toBe(added)
    const one = removeField(data, "name")
    expect(keys(one)).toEqual(["kind"])
    expect(removeField(one, "kind")).toBe(one)
  })

  it("renames in place, with the sample, and refuses a name that can't be", () => {
    const renamed = renameField(data, "name", "title")
    expect(keys(renamed)).toEqual(["title", "kind"])
    expect(renamed.sample[0]).toEqual({ id: 1, title: "A", kind: "a" })
    for (const name of ["", "id", "kind", "__proto__"])
      expect(renameField(data, "name", name)).toBe(data)
  })

  it("changes a type, taking the choices from the sample", () => {
    const chosen = updateField(data, "name", { type: "select" })
    expect(chosen.fields.name).toEqual({ type: "select", label: "Name", options: [{ value: "A" }] })
    expect(updateField(chosen, "name", { type: "text" }).fields.name).toEqual({
      type: "text",
      label: "Name",
    })
    const fresh = updateField(addField(data), "field", { type: "select" })
    expect(fresh.fields.field?.options).toEqual([{ value: "A" }, { value: "B" }])
  })

  it("forgets a label or a lock that says nothing", () => {
    const set = updateField(data, "name", { label: "", editable: false })
    expect(set.fields.name).toEqual({ type: "text", editable: false })
    expect(updateField(set, "name", { editable: true }).fields.name).toEqual({ type: "text" })
    expect(updateField(data, "nope", { label: "x" })).toBe(data)
  })
})

describe("previewItems", () => {
  it("shows the sample, else makes rows up from the fields, the same each time", () => {
    expect(previewItems(data)).toBe(data.sample)
    const fields: Fields = {
      title: { type: "text" },
      s: { type: "select", options: [{ value: "x" }, { value: "y" }] },
      n: { type: "number" },
      d: { type: "date" },
      b: { type: "boolean" },
      empty: { type: "select" },
      none: { type: "select", options: [] },
    }
    const rows = previewItems({ fields, sample: [] })
    expect(rows).toEqual(previewItems({ fields, sample: [] }))
    expect(rows).toHaveLength(24)
    expect(rows[0]).toMatchObject({ id: 1, title: "title 1", s: "x", d: "2026-03-17", b: false })
    expect(rows[1]?.s).toBe("y")
  })

  it("centres the calendar on the dates of the rows", () => {
    const fields: Fields = { d: { type: "date" } }
    expect(
      todayOf([{ d: "2025-01-09" }, { d: "2025-01-01" }, { d: "2025-01-05T08:00:00Z" }], fields),
    ).toBe("2025-01-05")
    expect(todayOf([{ d: null }], fields)).toBeUndefined()
  })
})

describe("data and start view in the state", () => {
  it("has the documented fields until others are described", () => {
    expect(Object.keys(projectFields(INITIAL))).toContain("urgent")
    const own = setData(INITIAL, data)
    expect(projectFields(own)).toBe(own.data?.fields)
    expect(restore(serialize(own))).toEqual(own)
    expect(setData(own, null).data).toBeNull()
    expect(setData(own, { fields: {}, sample: [] }).data).toBeNull()
  })

  it("keeps of a start view what these fields have, and says what it left", () => {
    const state = setStart(INITIAL, "layout=board&columns=status&group=nope&item=3&view=v1&q=x")
    expect(startOf(state)).toEqual({ query: "layout=board&q=x&columns=status", dropped: ["group"] })
    expect(restore(serialize(state))).toEqual(state)
    expect(startOf(INITIAL)).toEqual({ query: "", dropped: [] })
    expect(setStart(INITIAL, "q=".padEnd(5000, "a")).start).toBe("")
  })
})
