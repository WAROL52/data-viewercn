import { readFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
import registry from "../../../registry.json"
import { DEFAULT_PROJECT, type Project } from "../project"
import { itemsFor, shippedBy } from "./items"

const project = (patch: Partial<Project>): Project => ({ ...DEFAULT_PROJECT, ...patch })

describe("registry.json", () => {
  // The CLI rewrites "@/…" to the aliases of a project for every type but registry:file: a
  // component left as one imports, in a package of a monorepo, the components of the application.
  it("gives its code a type whose imports the CLI rewrites", () => {
    const aliased = registry.items
      .flatMap((item) => item.files)
      .filter((file) => /from "@\//.test(readFileSync(file.path, "utf8")))
    expect(aliased.length).toBeGreaterThan(0)
    expect(aliased.filter((file) => file.type === "registry:file")).toEqual([])
  })
})

describe("itemsFor", () => {
  it("installs everything with one item when every layout is wanted", () => {
    expect(itemsFor(DEFAULT_PROJECT)).toEqual(["data-viewercn"])
  })

  it("installs only what is needed for some layouts, with the stylesheet", () => {
    expect(itemsFor(project({ layouts: ["board"] }))).toEqual([
      "data-viewercn-board",
      "data-viewercn-styles",
    ])
    expect(itemsFor(project({ layouts: ["table"], slice: true, actions: true }))).toEqual([
      "data-viewercn-table",
      "data-viewercn-slice-panel",
      "data-viewercn-actions",
    ])
  })

  it("does not list what another item brings", () => {
    expect(itemsFor(project({ layouts: ["table", "dashboard"] }))).toEqual([
      "data-viewercn-dashboard",
      "data-viewercn-styles",
    ])
  })

  it("adds the server items with Prisma", () => {
    expect(itemsFor(project({ prisma: true }))).toEqual([
      "data-viewercn",
      "data-viewercn-prisma",
      "data-viewercn-query",
    ])
  })

  it("only ever names items of the registry, whatever the answers", () => {
    const names = registry.items.map((item) => item.name)
    for (let mask = 1; mask < 32; mask++) {
      const layouts = (["table", "board", "roadmap", "chart", "dashboard"] as const).filter(
        (_, i) => mask & (1 << i),
      )
      for (const flags of [false, true])
        for (const item of itemsFor(
          project({ layouts, slice: flags, actions: flags, prisma: flags }),
        ))
          expect(names).toContain(item)
    }
  })
})

describe("shippedBy", () => {
  it("follows what an item depends on, down to its files", () => {
    const files = shippedBy(["data-viewercn-dashboard"])
    for (const file of ["react/table", "react/view-body", "react/viewer", "model/fields"])
      expect(files.has(file)).toBe(true)
    expect(files.has("react/layouts")).toBe(false)
    expect(shippedBy(["data-viewercn"]).has("react/layouts")).toBe(true)
  })
})
