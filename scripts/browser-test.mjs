// Drives the playground in a real browser with agent-browser (npm i -g agent-browser): what jsdom
// can't tell, like real focus, real pointers and the colors that are painted (pnpm run test:browser).

import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { startPlayground } from "./playground-server.mjs"

const SESSION = "data-viewercn-test"

function browser(...args) {
  const run = spawnSync("agent-browser", ["--session", SESSION, "--json", ...args], {
    encoding: "utf8",
    timeout: 60_000,
  })
  if (run.error) throw run.error
  const reply = JSON.parse(run.stdout)
  if (!reply.success) throw new Error(`agent-browser ${args.join(" ")}: ${reply.error}`)
  return reply.data
}

const js = (code) => browser("eval", code).result
const press = (...keys) => {
  for (const key of keys) browser("press", key)
}
const click = (role, name) => browser("find", "role", role, "click", "--name", name)
const param = (key) => js(`new URLSearchParams(location.search).get("${key}")`)
const focused = () =>
  js(`[document.activeElement.dataset.slot, document.activeElement.getAttribute("aria-label")]`)
const focusedRole = () => js(`document.activeElement.getAttribute("role")`)
const labels = (selector) =>
  js(
    `[...document.querySelectorAll(${JSON.stringify(selector)})].map((e) => e.getAttribute("aria-label") ?? e.textContent)`,
  )

/** Waits for the page to reach a value, then returns what it last saw. */
async function until(read, done) {
  let value = read()
  for (let i = 0; i < 40 && !done(value); i++) {
    await new Promise((r) => setTimeout(r, 100))
    value = read()
  }
  return value
}
const becomes = async (read, expected) => {
  const wanted = JSON.stringify(expected)
  assert.deepEqual(await until(read, (v) => JSON.stringify(v) === wanted), expected)
}

/** Text under 4.5:1 and control edges or chart marks under 3:1, as painted (WCAG 1.4.3, 1.4.11). */
const CONTRAST = `(() => {
  const ctx = Object.assign(document.createElement("canvas"), { width: 1, height: 1 })
    .getContext("2d", { willReadFrequently: true })
  const rgba = (color) => {
    ctx.clearRect(0, 0, 1, 1)
    ctx.fillStyle = color
    ctx.fillRect(0, 0, 1, 1)
    const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data
    return [r, g, b, a / 255]
  }
  const over = ([r, g, b, a], under) => [r, g, b].map((c, i) => c * a + under[i] * (1 - a))
  const behind = (el) => {
    const layers = []
    for (let e = el; e; e = e.parentElement) layers.push(rgba(getComputedStyle(e).backgroundColor))
    const canvas = matchMedia("(prefers-color-scheme: dark)").matches ? [0, 0, 0] : [255, 255, 255]
    return layers.reduceRight((under, layer) => over(layer, under), canvas)
  }
  const light = (rgb) => {
    const [r, g, b] = rgb.map((c) => {
      const v = c / 255
      return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
    })
    return 0.2126 * r + 0.7152 * g + 0.0722 * b
  }
  const ratio = (a, b) => {
    const [hi, lo] = [light(a), light(b)].sort((x, y) => y - x)
    return (hi + 0.05) / (lo + 0.05)
  }
  const seen = (el) =>
    el.checkVisibility({ opacityProperty: true, visibilityProperty: true }) &&
    el.getBoundingClientRect().width > 1 &&
    !el.closest("[inert], [aria-disabled=true], :disabled, [data-disabled], nextjs-portal")
  const failures = []
  const check = (el, color, under, min, what) => {
    const found = ratio(over(rgba(color), under), under)
    if (found < min) {
      const name = (el.getAttribute("aria-label") || el.textContent || "").trim().slice(0, 30)
      failures.push(what + " " + found.toFixed(2) + ":1 " + (el.dataset.slot || el.tagName) + " " + name)
    }
  }
  for (const el of document.body.querySelectorAll("*")) {
    if (!seen(el)) continue
    if (![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue
    const style = getComputedStyle(el)
    const svg = el instanceof SVGElement
    check(el, svg ? style.fill : style.color, behind(el), 4.5, "text")
  }
  // Text fields only: a button is found by its label (WCAG 1.4.11).
  for (const el of document.querySelectorAll("[data-slot=input-group], input[data-slot=input]:not([data-slot=input-group] *)")) {
    if (seen(el)) check(el, getComputedStyle(el).borderTopColor, behind(el.parentElement), 3, "edge")
  }
  for (const el of document.querySelectorAll("[data-slot=chart-drawing] path")) {
    const fill = getComputedStyle(el).fill
    // ECharts lays invisible paths over its legend, to take the pointer.
    if (seen(el) && fill !== "none" && rgba(fill)[3] > 0 && Number(getComputedStyle(el).fillOpacity) > 0) {
      check(el, fill, behind(el.closest("svg")), 3, "mark")
    }
  }
  return failures
})()`

const { base, stop } = await startPlayground()
const open = async (path) => {
  browser("open", base + path)
  // The page answers keys and clicks once React has taken it over.
  await becomes(
    () =>
      js(
        `!!document.querySelector("main *") && Object.keys(document.querySelector("[data-slot=viewer]") ?? {}).some((k) => k.startsWith("__react"))`,
      ),
    true,
  )
}

const checks = {
  "table: a cell is edited from the keyboard, and the grid is one tab stop": async () => {
    await open("/hybrid")
    browser("focus", "[data-slot=table-cell]")
    // Enter opens the item from its title: F2 renames it in place.
    press("F2", "Control+a")
    browser("keyboard", "type", "Signin")
    press("Enter")
    await becomes(
      () => js(`document.querySelector("[data-slot=table-cell]").textContent`),
      "Signin",
    )
    press("Tab")
    assert.equal(js(`!!document.activeElement.closest("[data-slot=table]")`), false)
  },
  "table: on a narrow screen no cell overlaps, and the title stays in sight": async () => {
    browser("set", "viewport", "360", "800")
    try {
      await open("/hybrid")
      const grid = "document.querySelector('[data-slot=table]')"
      assert.equal(js("document.documentElement.scrollWidth"), 360)
      assert.deepEqual(
        js(
          `[...${grid}.querySelectorAll('[role=gridcell],[role=columnheader]')].filter((c) => c.scrollWidth > c.clientWidth + 1).map((c) => c.textContent)`,
        ),
        [],
      )
      const title = `Math.round(${grid}.querySelector('[data-slot=table-cell]').getBoundingClientRect().x)`
      const before = js(title)
      js(`${grid}.scrollLeft = ${grid}.scrollWidth`)
      assert.equal(js(title), before)
      // A cell reached by keyboard is not left under the pinned titles: to the end of a row, then
      // back to its second column.
      js(`${grid}.scrollLeft = 0`)
      browser("focus", "[data-slot=table-header]")
      press("ArrowDown", "End", ...Array(6).fill("ArrowLeft"))
      assert.equal(js("document.activeElement.textContent"), "Done")
      assert.equal(
        js(
          `document.activeElement.getBoundingClientRect().left >= ${grid}.querySelector('[data-slot=table-cell]').getBoundingClientRect().right - 1`,
        ),
        true,
      )
    } finally {
      browser("set", "viewport", "1280", "800")
    }
  },
  "table: a click stays in the editor, and a refused value says why in the cell": async () => {
    await open("/hybrid")
    browser("focus", "[data-slot=table-header]")
    press("ArrowDown", "ArrowRight", "Enter")
    browser("click", "[data-slot=table-input]")
    press("Control+a")
    browser("keyboard", "type", "Nope")
    press("Enter")
    await becomes(
      () => js(`document.querySelector("[data-slot=table-cell] [role=alert]")?.textContent ?? ""`),
      "Choose one of: Todo, In progress, Done.",
    )
  },
  "board: Space carries a card to the next list, Enter opens it": async () => {
    await open("/hybrid?layout=board")
    browser("focus", "[data-slot=board-card]")
    press("Space", "ArrowRight", "Space")
    await becomes(
      () => labels('[aria-label="In progress"] [role=option]').includes("Email receipts"),
      true,
    )
    press("Enter")
    await becomes(() => param("item"), "4")
  },
  "roadmap: arrows move a bar, Enter and a click open it, a drag does not": async () => {
    await open("/hybrid?layout=roadmap")
    const bar = "[data-slot=roadmap-bar][data-span-id='1']"
    browser("focus", bar)
    press("ArrowRight")
    await becomes(() => labels(bar), ["Login page, Feb 3, 2026 – Feb 14, 2026"])
    const box = js(
      `(() => { const r = document.querySelector("${bar}").getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] })()`,
    )
    const [x, y] = box.map(Math.round)
    browser("mouse", "move", String(x), String(y))
    browser("mouse", "down")
    browser("mouse", "move", String(x + 60), String(y))
    browser("mouse", "up")
    await until(
      () => labels(bar)[0],
      (name) => !name.includes("Feb 3,"),
    )
    assert.equal(param("item"), null)
    press("Enter")
    await becomes(() => param("item"), "1")
    await open("/hybrid?layout=roadmap")
    browser("click", bar)
    await becomes(() => param("item"), "1")
  },
  "chart: a mark of a date axis keeps the items of its month": async () => {
    await open("/hybrid?layout=chart&chart=column&x=start")
    browser("focus", "[data-slot=chart-mark]")
    press("Enter")
    await becomes(() => param("sliceValue"), "2026-02")
    await becomes(() => js(`document.querySelectorAll("[data-slot=chart-mark]").length`), 1)
  },
  "dashboard: sections are cut in places, filled, moved and removed": async () => {
    const menu = (trigger, item) => {
      browser("focus", `[aria-label="${trigger}"]`)
      press("Enter")
      return becomes(() => labels("[role=menuitem]").includes(item), true).then(() =>
        click("menuitem", item),
      )
    }
    const sections = () => js(`document.querySelectorAll("[data-slot=dashboard-section]").length`)
    const blocks = () => labels("[data-slot=dashboard-block]")
    await open("/hybrid?layout=dashboard")
    // The dashboard is kept from one run to the next: start from the one given.
    js(`localStorage.removeItem("data-viewercn:dashboard")`)
    await open("/hybrid?layout=dashboard")
    // The tabs appear once the page runs, and push down what is under them.
    await becomes(() => labels("button").includes("New view"), true)
    click("button", "Edit dashboard")
    await menu("Add a section at position 3", "Two halves")
    await becomes(sections, 3)
    await menu("Add to Section 3, place 2", "Board")
    await becomes(() => blocks().includes("Board"), true)
    // A block dragged by the keyboard onto another changes places with it.
    browser("focus", '[data-slot=dashboard-grip][aria-label="Items"]')
    press("Space")
    press("ArrowRight")
    press("Space")
    await becomes(() => blocks().slice(0, 2), ["By status", "Items"])
    browser("focus", "[data-slot=dashboard-handle]")
    press("Space")
    press("ArrowDown")
    press("Space")
    await becomes(() => blocks()[0], "Latest items")
    await menu("Actions for Section 1", "Delete")
    await becomes(() => labels("[role=alertdialog]").length, 1)
    click("button", "Delete")
    await becomes(sections, 2)
    // Kept in the browser, not in the URL.
    const url = js(`location.search`)
    await open("/hybrid?layout=dashboard")
    await becomes(sections, 2)
    await becomes(() => url, "?layout=dashboard")
    // With more items than fit, each view is held to the height of its block and scrolls inside.
    js(`localStorage.removeItem("data-viewercn:dashboard")`)
    await open("/demo?layout=dashboard")
    // Each view is held to the height of its block, and scrolls inside it.
    await becomes(
      () =>
        js(`[...document.querySelectorAll("[data-slot=dashboard-block]")].filter((block) => {
          const view = block.querySelector(":scope > [data-slot=viewer]")
          return view && view.getBoundingClientRect().height > block.clientHeight + 1
        }).map((block) => block.getAttribute("aria-label"))`),
      [],
    )
    await becomes(
      () =>
        js(`(() => {
          const table = document.querySelector("[data-slot=dashboard-block] [data-slot=table]")
          table.scrollTop = 200
          return table.scrollTop
        })()`),
      200,
    )
    // A filter of its own takes the height of a field, and a slice leaves the table its scroll.
    click("button", "Filter Latest items")
    click("button", "Configure Latest items")
    browser("find", "text", "Slice by:", "click")
    await becomes(() => labels("[role=menuitemradio]").includes("Assignee"), true)
    click("menuitemradio", "Assignee")
    press("Escape", "Escape")
    await becomes(
      () =>
        js(`(() => {
          const table = document.querySelector("[data-slot=dashboard-block] [data-slot=table]")
          const block = table.closest("[data-slot=dashboard-block]")
          return [
            block.querySelector("search").offsetHeight < 80,
            table.getBoundingClientRect().bottom <= block.getBoundingClientRect().bottom,
          ]
        })()`),
      [true, true],
    )
    // A board and a roadmap scroll themselves: their bar and headings stay where they are.
    js(`(() => {
      const key = "data-viewercn:dashboard"
      const kept = JSON.parse(localStorage.getItem(key))
      Object.assign(kept.blocks[0], { kind: "board", view: "layout=board&group=status" })
      Object.assign(kept.blocks[1], { kind: "roadmap", view: "layout=roadmap" })
      localStorage.setItem(key, JSON.stringify(kept))
    })()`)
    await open("/demo?layout=dashboard")
    await becomes(
      () =>
        js(`["board", "roadmap"].map((slot) => {
          const view = document.querySelector("[data-slot=dashboard-block] [data-slot=" + slot + "]")
          const body = view.closest("[data-slot=dv-block-body]")
          return [body.scrollHeight <= body.clientHeight + 1, view.scrollHeight > view.clientHeight]
        })`),
      [
        [true, true],
        [true, true],
      ],
    )
  },
  "view actions: full screen covers the page, its menus above": async () => {
    await open("/demo?layout=table")
    click("button", "Full screen")
    await becomes(
      () =>
        js(`(() => {
          const view = document.querySelector("[data-slot=viewer][data-full]")
          const box = view.getBoundingClientRect()
          return [box.top, box.left, box.height === innerHeight, view.querySelector("[data-slot=table]").getBoundingClientRect().bottom <= innerHeight]
        })()`),
      [0, 0, true, true],
    )
    click("button", "Export")
    await becomes(() => labels("[role=menuitem]"), ["CSV", "JSON"])
    await becomes(
      () =>
        js(`(() => {
          const item = document.querySelector("[role=menuitem]")
          const box = item.getBoundingClientRect()
          return item.contains(document.elementFromPoint(box.x + 4, box.y + 4))
        })()`),
      true,
    )
    press("Escape")
    click("button", "Exit full screen")
    await becomes(() => labels("[data-slot=viewer][data-full]").length, 0)
  },
  "view tabs: create, rename, duplicate and delete": async () => {
    await open("/hybrid")
    js("localStorage.clear()")
    await open("/hybrid")
    const tabs = () => labels("[role=tab]")
    click("button", "New view")
    click("menuitem", "Table")
    await becomes(tabs, ["View 1"])
    // The open tab's "…" sits on the tab, and shows up under the pointer.
    const options = '[aria-label="Options for View 1"]'
    const seen = () => js(`getComputedStyle(document.querySelector('${options}')).opacity`)
    browser("mouse", "move", "0", "0")
    press("Escape")
    browser("focus", "body")
    await becomes(seen, "0")
    browser("hover", "[role=tab]")
    await becomes(seen, "1")
    assert.equal(
      js(`(() => {
        const tab = document.querySelector("[role=tab]").getBoundingClientRect()
        const menu = document.querySelector('${options}').getBoundingClientRect()
        return menu.left > tab.left && menu.right < tab.right && menu.top > tab.top
      })()`),
      true,
    )
    click("button", "Options for View 1")
    click("menuitem", "Rename")
    await becomes(() => focused()[1], "Rename")
    press("Control+a")
    browser("keyboard", "type", "Sprint")
    press("Enter")
    await becomes(tabs, ["Sprint"])
    await becomes(focusedRole, "tab")
    click("button", "Options for Sprint")
    click("menuitem", "Duplicate")
    await becomes(tabs, ["Sprint", "Sprint (copy)"])
    // A drag carries the first tab past the second.
    const [from, to] = js(
      `[...document.querySelectorAll("[role=tab]")].map((t) => {
        const r = t.getBoundingClientRect()
        return [Math.round(r.x + r.width / 2), Math.round(r.y + r.height / 2)]
      })`,
    )
    browser("mouse", "move", String(from[0]), String(from[1]))
    browser("mouse", "down")
    for (const step of [0.4, 0.8, 1.2]) {
      browser(
        "mouse",
        "move",
        String(Math.round(from[0] + (to[0] - from[0]) * step)),
        String(from[1]),
      )
    }
    browser("mouse", "up")
    await becomes(tabs, ["Sprint (copy)", "Sprint"])
    click("button", "Options for Sprint (copy)")
    click("menuitem", "Delete")
    click("button", "Delete")
    await becomes(tabs, ["Sprint"])
    await becomes(focusedRole, "tab")
  },
}

const pageStatus = () => js(`document.querySelector("[data-slot=dv-pages]")?.textContent`)
const scrollTable = () => js(`void (document.querySelector("[data-slot=table]").scrollTop = 1e6)`)

checks["server pages: more come with the scroll, and the numbers are of every item"] = async () => {
  await open("/prisma")
  await becomes(pageStatus, "50 of 240 items loadedLoad more")
  // Its button stays under the table, in the window.
  assert.equal(
    js(
      `document.querySelector("[data-slot=dv-pages]").getBoundingClientRect().bottom <= innerHeight`,
    ),
    true,
  )
  scrollTable()
  await becomes(pageStatus, "100 of 240 items loadedLoad more")
  await open("/prisma?group=status&slice=priority&q=assignee%3AAna")
  await becomes(pageStatus, "22 of 22 items loaded")
  const total = js(
    `[...document.querySelectorAll("[data-slot=dv-slice] [data-slot=toggle-group] button")]
      .reduce((sum, b) => sum + Number(b.lastElementChild.textContent), 0)`,
  )
  assert.equal(total, 22)
}

checks["server board: each column is read on its own, and a moved card keeps the focus"] =
  async () => {
    await open("/prisma?layout=board")
    const counts = () => labels(".dv-column-head [data-slot=badge]").map(Number)
    const cards = () =>
      js(
        `[...document.querySelectorAll(".dv-column")].map((c) => c.querySelectorAll("strong").length)`,
      )
    await until(counts, (c) => c.length === 5)
    const before = counts()
    // A page of 50 each, whatever the database holds: none is asked for before the cards it
    // follows are there.
    const first = before.reduce((sum, count) => sum + Math.min(count, 50), 0)
    await becomes(pageStatus, `${first} of 240 items loaded`)
    assert.equal(
      before.reduce((a, b) => a + b),
      240,
    )
    // The ends of the columns are reached: the rest comes.
    await becomes(() => {
      js(`void (document.querySelector(".dv-board").scrollTop = 1e6)`)
      return cards()
    }, before)
    js(`void (document.querySelector(".dv-board").scrollTop = 0)`)
    js(`void document.querySelector(".dv-column strong").parentElement.focus()`)
    const title = () => js(`document.activeElement.querySelector("strong")?.textContent ?? null`)
    const moved = title()
    // There, then back: the database is left as it was found.
    for (const [arrow, expected] of [
      ["ArrowRight", [before[0] - 1, before[1] + 1, ...before.slice(2)]],
      ["ArrowLeft", before],
    ]) {
      press("Space", arrow, "Space")
      await becomes(counts, expected)
      await becomes(title, moved)
    }
  }

checks["server chart: the numbers are of every item, and none is sent"] = async () => {
  await open("/prisma?layout=chart&x=status&cflags=dataTable%2Cvalues")
  const total = () =>
    js(
      `[...document.querySelectorAll("[data-slot=viewer] tbody tr td:last-child")]
        .reduce((sum, cell) => sum + Number(cell.textContent), 0)`,
    )
  await becomes(total, 240)
  await becomes(pageStatus, null)
}

checks["server dashboard: each block is read on its own, over every item"] = async () => {
  await open("/prisma?layout=dashboard")
  js(`localStorage.removeItem("data-viewercn:dashboard")`)
  await open("/prisma?layout=dashboard")
  const stat = () => js(`document.querySelector(".dv-stat-value strong")?.textContent ?? null`)
  const table = () => labels("[data-slot=dashboard-block] [data-slot=dv-pages] [role=status]")
  await becomes(stat, "240")
  await becomes(table, ["50 of 240 items loaded"])
  // The dashboard's own filter holds every block.
  await open("/prisma?layout=dashboard&q=status%3Adone")
  await until(stat, (n) => Number(n) > 0 && Number(n) < 240)
}

checks["server roadmap: the markers are of every item, and lead to rows still to come"] =
  async () => {
    await open("/prisma?layout=roadmap&markers=due")
    await becomes(pageStatus, "50 of 240 items loadedLoad more")
    assert.equal(js(`document.querySelector(".dv-gantt-corner").textContent`), "240 items")
    // What the furthest day marked holds, whose rows are pages away.
    const marked = js(`[...document.querySelectorAll(".dv-gantt-flag")].at(-1).ariaLabel`)
    js(`void (document.querySelector("[data-slot=roadmap]").scrollTop = 1e6)`)
    await until(pageStatus, (text) => text !== "50 of 240 items loadedLoad more")
    js(`void [...document.querySelectorAll(".dv-gantt-flag")].at(-1).focus()`)
    press("Enter")
    // One item: Enter goes to it. Several: its card takes the keyboard, and Enter picks one.
    const found = () =>
      js(`document.querySelector(".dv-gantt-row[data-found]")?.textContent ?? null`)
    const card = () => js(`Boolean(document.querySelector("[data-slot=popover-content]"))`)
    await until(() => card() || found() !== null, Boolean)
    if (card()) press("Enter")
    await until(found, (text) => text !== null)
    assert.ok(
      marked.includes(js(`document.querySelector(".dv-gantt-row[data-found] button").title`)),
    )
  }

for (const scheme of ["light", "dark"]) {
  checks[`contrast, ${scheme}: text at 4.5:1, control edges and chart marks at 3:1`] = async () => {
    browser("set", "media", scheme)
    const failures = []
    const measure = async (where) => {
      // Popups fade in: measure once nothing is animating.
      await becomes(() => js("document.getAnimations().length"), 0)
      failures.push(...js(CONTRAST).map((f) => `${where}: ${f}`))
    }
    for (const path of [
      "",
      "?group=status",
      "?layout=board",
      "?layout=roadmap",
      "?layout=chart&chart=pie",
      "?layout=dashboard",
    ]) {
      await open(`/hybrid${path}`)
      await measure(path || "table")
    }
    await open("/hybrid?item=1")
    await measure("detail")
    await open("/hybrid")
    click("button", "View")
    await measure("view menu")
    assert.deepEqual(failures, [])
  }
}

let failed = 0
try {
  browser("set", "viewport", "1280", "800")
  for (const [name, check] of Object.entries(checks)) {
    try {
      browser("errors", "--clear")
      await check()
      assert.deepEqual(browser("errors").errors, [], "the page threw")
      console.log(`  ok    ${name}`)
    } catch (e) {
      failed++
      console.log(
        `  FAIL  ${name}\n        ${e.message.split("\n").slice(0, 40).join("\n        ")}`,
      )
    }
  }
} finally {
  browser("close")
  stop()
}
process.exitCode = failed ? 1 : 0
