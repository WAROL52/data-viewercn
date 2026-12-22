/** The registry describes what the package reads: nothing missing, nothing that is gone. */
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { describe, expect, it } from "vitest"
import { CHART_COLORS, NEUTRAL } from "../../../src/model/chart"
import { en } from "../../../src/model/i18n"
import { SCALE } from "../../../src/react/chart-variants"
import { INTERNAL_VARIABLES, MESSAGE_GROUPS, messageGroups, SETTINGS, setting } from "./index"

const root = path.resolve(import.meta.dirname, "../../..")
const read = (file: string): string => readFileSync(path.join(root, file), "utf8")
const sources = (dir: string): string =>
  readdirSync(path.join(root, dir), { recursive: true, encoding: "utf8" })
    .filter((name) => /\.(css|ts|tsx)$/.test(name) && !/\.test\.tsx?$|^test\//.test(name))
    .map((name) => read(path.join(dir, name)))
    .join("\n")

const captured = (text: string, pattern: RegExp): string[] =>
  [...text.matchAll(pattern)].map((match) => match[1] as string)

const src = sources("src")
/** The tokens of a shadcn theme, which components name through Tailwind classes. */
const THEME_TOKENS = captured(read("playground/app/globals.css"), /--color-([a-z-]+): var/g)
const classes = `${sources("src/react")}\n${sources("components/ui")}`
const used = new Set([
  ...captured(src, /var\(\s*(--[\w-]+)/g),
  ...captured(src, /get\("(--[\w-]+)"/g),
  ...THEME_TOKENS.filter((token) =>
    new RegExp(`(?<![\\w-])(bg|text|border|ring|outline|fill|stroke)-${token}(?![\\w-])`).test(
      classes,
    ),
  ).map((token) => `--${token}`),
])
const described = new Set(SETTINGS.flatMap((s) => (s.variable ? [s.variable] : [])))

describe("the CSS variables", () => {
  it("has a setting for every variable the package reads", () => {
    const forgotten = [...used].filter(
      (name) => !described.has(name as `--${string}`) && !(name in INTERNAL_VARIABLES),
    )
    expect(forgotten).toEqual([])
  })

  it("describes no variable that nothing reads any more", () => {
    expect([...described].filter((name) => !used.has(name))).toEqual([])
    expect(Object.keys(INTERNAL_VARIABLES).filter((name) => !src.includes(name))).toEqual([])
  })

  it("gives every setting an id of its own, and a target", () => {
    expect(new Set(SETTINGS.map((s) => s.id)).size).toBe(SETTINGS.length)
    expect(SETTINGS.filter((s) => !s.variable && !s.property)).toEqual([])
  })

  it("names contrasts between settings that exist", () => {
    for (const s of SETTINGS)
      for (const pair of s.contrast ?? []) expect(setting(pair.with)?.control).toBe("color")
    expect(setting("nothing")).toBeUndefined()
  })
})

describe("the defaults are the package's", () => {
  const css = read("src/react/data-viewercn.css")
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, selector, body]) => ({
    selector: (selector as string).replace(/\/\*[\s\S]*?\*\//g, "").trim(),
    body: body as string,
  }))

  it("has the heights of the stylesheet", () => {
    const heights = SETTINGS.filter((s) => s.group === "density")
    expect(heights.length).toBeGreaterThan(0)
    for (const s of heights) {
      const rule = rules.find((r) => r.selector === s.selector && r.body.includes(`${s.variable}:`))
      expect(rule?.body, s.id).toContain(`${s.variable}: ${s.defaults.light};`)
    }
    // Every height the stylesheet declares is one of them.
    const declared = rules.flatMap((r) =>
      captured(r.body, /(--dv-(?:head-height|row-height|half)):/g).map((v) => `${r.selector} ${v}`),
    )
    expect(declared.sort()).toEqual(heights.map((s) => `${s.selector} ${s.variable}`).sort())
  })

  it("has the colors of the charts", () => {
    const painted = (mode: "light" | "dark", id: string) => setting(id)?.defaults[mode]
    const written = [...CHART_COLORS, NEUTRAL].map((value) =>
      /var\((--[\w-]+), light-dark\((#\w+), (#\w+)\)\)/.exec(value),
    )
    for (const [, name, light, dark] of written as RegExpExecArray[]) {
      expect(painted("light", (name as string).slice(2))).toBe(light)
      expect(painted("dark", (name as string).slice(2))).toBe(dark)
    }
    expect([painted("light", "chart-heat-low"), painted("dark", "chart-heat-high")]).toEqual(
      SCALE.heat,
    )
    expect([painted("light", "chart-green-low"), painted("light", "chart-green-high")]).toEqual(
      SCALE.green,
    )
    expect([painted("light", "chart-warm-low"), painted("light", "chart-warm-high")]).toEqual(
      SCALE.warm,
    )
    expect(["chart-bad", "chart-warn", "chart-good"].map((id) => painted("dark", id))).toEqual(
      SCALE.zones,
    )
  })
})

describe("the messages", () => {
  it("has a heading for every family of keys, and no heading without keys", () => {
    const families = new Set(Object.keys(en).map((key) => key.split(".")[0]))
    expect(Object.keys(MESSAGE_GROUPS).sort()).toEqual([...families].sort())
  })

  it("lists every key once, under its family", () => {
    const groups = messageGroups()
    expect(groups.flatMap((g) => g.keys).sort()).toEqual(Object.keys(en).sort())
    for (const group of groups) {
      expect(group.label).toBe(MESSAGE_GROUPS[group.id])
      expect(group.keys.every((key) => key.split(".")[0] === group.id)).toBe(true)
    }
  })
})
