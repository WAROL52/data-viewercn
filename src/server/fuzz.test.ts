/**
 * Two tenants in one table, and requests drawn at random (`src/test/fuzz.ts`): a browser can send
 * anything, sees only its rows, and gets what the browser's engine would show of them.
 */
import assert from "node:assert/strict"
import { afterAll, beforeAll, test } from "vitest"
import { z } from "zod"
import { buildChartModel } from "../model/chart"
import { aggregate, runView, type ServerGroup, toRequest } from "../model/engine"
import type { Item } from "../model/fields"
import { AGG_OPS, CHART_TYPES, defaultState, LAYOUTS, resolveChart } from "../model/state"
import { db, dialect } from "../test/database"
import { anything, type Draw, draw, filter, forAll, RUNS, SEED, TRAPS, text } from "../test/fuzz"
import { createPrismaSource, RequestError } from "./source"

const TODAY = "2026-03-10"
/** Where the rows of the second tenant start. */
const OTHER = 1000

const source = createPrismaSource<"a" | "b">({
  ...dialect,
  model: db.issue,
  schema: z.object({
    id: z.number(),
    title: z.string(),
    status: z.enum(["todo", "doing", "done"]),
    priority: z.enum(["p0", "p1", "p2"]).nullable(),
    estimate: z.number().nullable(),
    due: z.date().nullable(),
    planned: z.iso.date().nullable(),
    urgent: z.boolean(),
    assignee: z.string().nullable(),
    labels: z.array(z.string()),
  }),
  columns: { assignee: "assignee.name", labels: "labels.name" },
  scope: (tenant) => ({ id: tenant === "a" ? { lt: OTHER } : { gte: OTHER } }),
  me: () => "Ana",
  today: () => TODAY,
})

/** A database and the browser add floats in different orders. */
const rounded = (n: unknown) => (typeof n === "number" ? Math.round(n * 1e9) / 1e9 : n)

const NAMES = Object.keys(source.fields)
const TITLES = ["Login page", "login", "Cart", "100% done_now", "Été", "a\\b", "Search-box", "z*z"]
const PEOPLE = ["Ana", "Marc", "Zoé"]
const VALUES = [
  ...TITLES,
  ...PEOPLE,
  "todo",
  "done",
  "p0",
  "p2",
  "ui",
  "data",
  "3",
  "-1.5",
  "2.5",
  "true",
  "yes",
  "2026-03-01",
  "2026-03",
  "@today",
  "@me",
  "SECRET",
]

function row(random: Draw, id: number, titles: readonly string[], people: readonly string[]): Item {
  const day = () =>
    random.chance(0.2) ? null : `2026-0${1 + random.int(5)}-${10 + random.int(19)}`
  return {
    id,
    title: random.pick(titles),
    status: random.pick(["todo", "doing", "done"]),
    priority: random.chance(0.3) ? null : random.pick(["p0", "p1", "p2"]),
    estimate: random.chance(0.3) ? null : random.pick([-2, 0, 1, 3, 5, 8, 13]),
    due: day(),
    planned: day(),
    urgent: random.chance(0.3),
    assignee: random.chance(0.3) ? null : random.pick(people),
    labels: [...new Set(random.some(2, () => random.pick(["data", "pay", "ui"])))].sort(),
  }
}

const seeded = draw(SEED)
const mine = Array.from({ length: 40 }, (_, i) => row(seeded, i + 1, TITLES, PEOPLE))
// Nothing of the second tenant may show: its texts and numbers are found nowhere else.
const theirs = Array.from({ length: 40 }, (_, i) => ({
  ...row(seeded, OTHER + i, ["SECRET login", "SECRET cart"], ["SECRET person"]),
  estimate: 777_777,
}))

async function write(items: Item[]): Promise<void> {
  for (const item of items) {
    const { assignee, labels, due, ...plain } = item as Record<string, unknown>
    await db.issue.create({
      data: {
        ...(plain as { id: number; title: string; status: "todo" }),
        due: due ? new Date(due as string) : null,
        ...(assignee
          ? {
              assignee: {
                connectOrCreate: {
                  where: { name: assignee as string },
                  create: { name: assignee as string },
                },
              },
            }
          : {}),
        labels: {
          connectOrCreate: (labels as string[]).map((name) => ({
            where: { name },
            create: { name },
          })),
        },
      },
    })
  }
}

async function clear(): Promise<void> {
  await db.issue.deleteMany()
  await db.label.deleteMany()
  await db.user.deleteMany()
}

beforeAll(async () => {
  await clear()
  await write([...mine, ...theirs])
}, 60_000)
afterAll(async () => {
  await clear()
  await db.$disconnect()
})

const field = (random: Draw) => random.pick(random.chance(0.9) ? NAMES : TRAPS)
const forged = (random: Draw) =>
  btoa(
    encodeURIComponent(
      JSON.stringify({
        s: random.pick([0, 1, 3, 200, 201, -1]),
        n: random.pick([0, 1, 5, 39, 1000]),
        a: random.pick([1, 7, 40, OTHER, OTHER + 7, 1.5, "1", null, 2 ** 40]),
      }),
    ),
  )

/** A request as the view writes them, with names and values of any kind. */
function request(random: Draw): Record<string, unknown> {
  const asked: Record<string, unknown> = {}
  const maybe = (key: string, value: () => unknown, odds = 0.3) => {
    if (random.chance(odds)) asked[key] = value()
  }
  const held = () => ({ field: field(random), value: random.pick([...VALUES, "", "2026-Q1"]) })
  maybe("q", () => filter(random, NAMES, VALUES), 0.7)
  maybe("sort", () =>
    random.some(4, () => ({ field: field(random), dir: random.pick(["asc", "desc"]) })),
  )
  maybe("group", () => field(random))
  maybe("slice", held)
  maybe("sliceBy", () => field(random))
  maybe("columnsBy", () => field(random), 0.2)
  maybe("only", held, 0.2)
  maybe("aggregate", () => ({ op: random.pick(AGG_OPS), field: field(random) }))
  maybe("limit", () => random.pick([0, 1, 3, 50, 100_000]))
  maybe("cursor", () => forged(random), 0.2)
  maybe("itemsOnly", () => true, 0.1)
  maybe("within", () => ({ q: filter(random, NAMES, VALUES), slice: held() }), 0.15)
  maybe(
    "chart",
    () => ({
      ...resolveChart({ type: random.pick(CHART_TYPES) }, source.fields),
      x: field(random),
      ...(random.chance(0.5) ? { group: field(random), third: field(random) } : {}),
      y: { op: random.pick(AGG_OPS), field: field(random) },
    }),
    0.15,
  )
  maybe(
    "roadmap",
    () => ({ start: field(random), end: field(random), markers: [field(random)] }),
    0.15,
  )
  return asked
}

/** What the source answers, or that it refuses; anything else it throws is a fault. */
async function answer(asked: unknown, tenant: "a" | "b" = "a"): Promise<string> {
  try {
    return JSON.stringify(await source.query(asked, tenant))
  } catch (error) {
    if (error instanceof RequestError) return "refused"
    throw error
  }
}

const KEYS = [
  "q",
  "sort",
  "group",
  "slice",
  "sliceBy",
  "aggregate",
  "cursor",
  "limit",
  "only",
  "columnsBy",
  "itemsOnly",
  "chart",
  "locale",
  "within",
  "roadmap",
  ...TRAPS,
]

test("whatever is sent is answered or refused, never thrown", { timeout: 120_000 }, () =>
  forAll(
    (random) =>
      random.chance(0.2)
        ? anything(random, VALUES)
        : {
            ...request(random),
            ...Object.fromEntries(
              random.some(2, () => [random.pick(KEYS), anything(random, [...NAMES, ...VALUES])]),
            ),
          },
    async (asked) => assert.doesNotMatch(await answer(asked), /SECRET|777777/),
    RUNS * 3,
  ),
)

test("a tenant gets the same answer whether the other has rows or not", {
  timeout: 120_000,
}, async () => {
  const asked = Array.from({ length: RUNS }, (_, run) => request(draw(SEED + run)))
  // What the other tenant holds, asked for by name.
  asked.push(
    { q: "SECRET" },
    { q: "title:SECRET*", group: "assignee", sliceBy: "title" },
    { slice: { field: "assignee", value: "SECRET person" } },
    { only: { field: "estimate", value: "777777" }, aggregate: { op: "sum", field: "estimate" } },
    { cursor: btoa(encodeURIComponent(JSON.stringify({ s: 0, n: 1, a: OTHER }))) },
  )
  const both: string[] = []
  for (const one of asked) both.push(await answer(one))
  await db.issue.deleteMany({ where: { id: { gte: OTHER } } })
  await db.user.deleteMany({ where: { name: "SECRET person" } })
  try {
    for (const [index, one] of asked.entries())
      assert.equal(
        await answer(one),
        both[index],
        `FUZZ_SEED=${SEED + index} ${JSON.stringify(one)}`,
      )
  } finally {
    await write(theirs)
  }
})

test("any filter, sort and group shows what the browser shows", { timeout: 120_000 }, () =>
  forAll(
    (random) => ({
      ...defaultState(),
      layout: random.pick(LAYOUTS),
      // A NUL is refused by a server, not by a browser.
      q: filter(random, NAMES, VALUES).replaceAll("\u0000", ""),
      sort: random
        .some(3, () => ({
          field: random.pick(NAMES.filter((name) => name !== "labels")),
          dir: random.pick(["asc", "desc"] as const),
        }))
        .filter((rule, at, rules) => rules.findIndex((r) => r.field === rule.field) === at),
      ...(random.chance(0.3)
        ? { group: random.pick(["status", "priority", "urgent", "assignee", "estimate", "due"]) }
        : {}),
    }),
    async (view) => {
      const served = JSON.parse(await answer({ ...toRequest(view), limit: 200 }))
      const browser = runView(mine, source.fields, view, { today: TODAY, me: "Ana" })
      // A board is asked for by column: this is the order of one list.
      const shown = browser.groups ? browser.groups.flatMap((g) => g.items) : browser.items
      assert.deepEqual(
        served.items.map((i: Item) => i.id),
        shown.map((i) => i.id),
      )
    },
    RUNS * 2,
  ),
)

test("the numbers and the chart of any view are those of the browser", { timeout: 120_000 }, () =>
  forAll(
    (random) => ({
      view: {
        ...defaultState(),
        q: filter(random, NAMES, VALUES).replaceAll("\u0000", ""),
        group: random.pick(["status", "priority", "urgent", "assignee", "estimate", "due"]),
        aggregate: {
          op: random.pick(AGG_OPS),
          field: random.pick(["estimate", "due", "planned"]),
        },
      },
      chart: resolveChart(
        {
          type: random.pick(CHART_TYPES),
          x: random.pick(NAMES),
          y: { op: random.pick(AGG_OPS), field: "estimate" },
        },
        source.fields,
      ),
    }),
    async ({ view, chart }) => {
      const context = { today: TODAY, me: "Ana" }
      const served = JSON.parse(await answer({ ...toRequest(view), chart, limit: 0 }))
      const browser = runView(mine, source.fields, view, context)
      assert.equal(served.total, browser.total)
      assert.equal(
        rounded(served.aggregate),
        rounded(aggregate(browser.items, view.aggregate, source.fields)),
      )
      assert.deepEqual(
        served.groups.map((g: ServerGroup) => [g.key, g.count, rounded(g.aggregate)]),
        browser.groups?.map((g) => [g.key, g.items.length, rounded(g.aggregate)]),
      )
      assert.deepEqual(
        served.chart,
        JSON.parse(
          JSON.stringify(buildChartModel(browser.items, source.fields, chart, { today: TODAY })),
        ),
      )
    },
  ),
)
