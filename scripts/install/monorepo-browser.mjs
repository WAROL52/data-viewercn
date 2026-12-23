/** What a person does in the application of the monorepo, checked. */
import assert from "node:assert/strict"
import { browserSession } from "../browser.mjs"

const FIRST = `document.querySelector("[data-slot=table-cell]")?.textContent ?? ""`
const STATUS = `document.querySelector("[data-slot=dv-pages]")?.textContent ?? ""`
const DIALOG = `!!document.querySelector("[data-slot=dialog-content]:not([popover])")`
const POPUPS = `[...document.querySelectorAll(":popover-open, dialog[open]")].length`
const ALERT = `document.querySelector("[role=alert]")?.textContent ?? ""`
const settle = () => new Promise((resolve) => setTimeout(resolve, 600))

export async function checkInBrowser({ web, api }) {
  const { browser, js, becomes, run } = browserSession("data-viewercn-monorepo")
  const open = async (path) => {
    browser("open", web + path)
    await becomes(() => js(FIRST) !== "", true)
  }
  const click = (role, name) => browser("find", "role", role, "click", "--name", name)
  /** Clicks an item of the open menu once it is there: a slow machine opens a menu late. */
  const item = async (name) => {
    await becomes(
      () =>
        js(
          `[...document.querySelectorAll("[role=menuitem]")].some((e) => e.textContent.trim() === "${name}")`,
        ),
      true,
    )
    click("menuitem", name)
  }
  const press = (...keys) => {
    for (const key of keys) browser("press", key)
  }
  const type = (text) => browser("keyboard", "type", text)
  const rename = async (row, title) => {
    browser("focus", `[data-slot=table-cell][data-row-id="${row}"], [data-slot=table-cell]`)
    press("F2", "Control+a")
    type(title)
    press("Enter")
  }
  const served = async (tenant, request = {}) => {
    const answer = await fetch(`${api}/issues/query`, {
      method: "POST",
      headers: { authorization: `Bearer ${tenant}` },
      body: JSON.stringify(request),
    })
    return answer.json()
  }
  const inDialog = async () => {
    await open("/?tenant=acme")
    click("button", "Open in a dialog")
    await becomes(() => js(DIALOG) && js(FIRST) !== "", true)
  }

  const checks = {
    "rows come from PostgreSQL, those of the tenant": async () => {
      await open("/?tenant=acme")
      assert.equal(js(FIRST), "Acme task 01")
      assert.equal(js(`document.body.textContent.includes("Globex task")`), false)
    },
    "rows come a page at a time, until all 60 are there": async () => {
      await open("/?tenant=acme")
      // The end of a first page is already in sight: the next may have been asked for.
      await becomes(() => /^(20|40) of 60/.test(js(STATUS)), true)
      while (js(STATUS).includes("Load more")) {
        const before = js(STATUS)
        click("button", "Load more")
        await becomes(() => js(STATUS) !== before, true)
      }
      await becomes(() => js(STATUS), "60 of 60 items loaded")
    },
    "a filter typed in the box is answered by the server": async () => {
      await open("/?tenant=acme")
      browser("click", "[role=combobox]")
      type("status:done")
      press("Escape", "Enter")
      await becomes(() => js(STATUS).startsWith("20 of 20"), true)
      assert.equal(js(FIRST), "Acme task 03")
    },
    "a column header sorts, on the server": async () => {
      await open("/?tenant=acme")
      browser("click", "[aria-label='Sort by title']")
      browser("click", "[aria-label='Sort by title']")
      await becomes(() => js(FIRST), "Acme task 60")
      assert.equal(js(`new URLSearchParams(location.search).get("sort")`) !== null, true)
    },
    "an edit the server refuses says why, one it takes is kept": async () => {
      await open("/?tenant=acme&q=status%3Adone")
      await rename(3, "Renamed closed")
      await becomes(() => js(ALERT).startsWith("Not saved: A closed item stays as it is"), true)
      await open("/?tenant=acme&q=status%3Atodo")
      await rename(1, "Renamed by a person")
      await becomes(() => js(FIRST), "Renamed by a person")
      const kept = await served("acme", { q: "Renamed" })
      assert.deepEqual(
        kept.items.map((item) => item.title),
        ["Renamed by a person"],
      )
    },
    "each tenant sees and changes its own rows": async () => {
      await open("/?tenant=globex")
      await becomes(() => js(STATUS).startsWith("5 of 5"), true)
      assert.equal(js(`document.body.textContent.includes("Acme task")`), false)
      const stolen = await fetch(`${api}/issues/1`, {
        method: "PATCH",
        headers: { authorization: "Bearer globex" },
        body: JSON.stringify({ title: "Taken" }),
      })
      assert.equal(stolen.status, 404)
      assert.equal((await served("acme", { q: "Taken" })).total, 0)
    },
    "the application's own menu works beside the views": async () => {
      await open("/?tenant=acme")
      click("button", "App menu")
      await item("Settings")
      await becomes(() => js(`document.querySelector("output").textContent`), "settings")
    },
    "both libraries are styled: each package says where its classes are": async () => {
      await inDialog()
      // Classes written in packages/ui only, then in packages/data-views only.
      assert.equal(
        js(`getComputedStyle(document.querySelector("${"[data-slot=dialog-content]"}")).position`),
        "fixed",
      )
      const view = `[...document.querySelectorAll("[data-slot=viewer] button")].find((b) => b.textContent === "View")`
      assert.equal(js(`getComputedStyle(${view}).borderTopWidth`), "1px")
    },
    "in a dialog of the application, a popup of the view is above and takes the pointer":
      async () => {
        await inDialog()
        click("button", "View")
        click("menuitemradio", "Board")
        await becomes(() => js(`!!document.querySelector("[data-slot=board-card]")`), true)
        assert.equal(js(DIALOG), true)
      },
    ...Object.fromEntries(
      [
        [
          "the suggestions",
          () => {
            browser("click", "[data-slot=dialog-content] [role=combobox]")
            type("stat")
          },
        ],
        ["a menu", () => click("button", "View")],
        ["an item's sheet", () => browser("click", "[data-slot=table-cell] button")],
      ].map(([what, raise]) => [
        `Escape closes ${what} of the view, then the dialog`,
        async () => {
          await inDialog()
          raise()
          await becomes(() => js(POPUPS) > 0, true)
          press("Escape")
          await becomes(() => js(POPUPS), 0)
          // A dialog that closes is there for the time of its animation.
          await settle()
          assert.equal(js(DIALOG), true, "the dialog closed with the popup")
          press("Escape")
          await becomes(() => js(DIALOG), false)
        },
      ]),
    ),
    "in a dialog, the sheet of an item takes what is typed": async () => {
      await inDialog()
      browser("click", "[data-slot=table-cell] button")
      const input = "[data-slot=sheet-content] input, dialog input, [popover] input"
      await becomes(() => js(`!!document.querySelector("${input}")`), true)
      browser("click", input)
      press("Control+a")
      type("Typed in a sheet")
      await becomes(() => js(`document.activeElement.value`), "Typed in a sheet")
      assert.equal(js(DIALOG), true)
    },
  }
  try {
    browser("set", "viewport", "1280", "800")
    return await run(checks)
  } finally {
    browser("close")
  }
}
