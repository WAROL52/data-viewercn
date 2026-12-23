/**
 * The accessibility rules axe knows (WCAG 2.1 A and AA), on each layout, on what opens over it and
 * on what a view says when it has nothing to show.
 */
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { createRequire } from "node:module"

const AXE = readFileSync(createRequire(import.meta.url).resolve("axe-core/axe.min.js"), "utf8")

/**
 * Two rules are left out. `heading-order` is about the page around a view, whose headings it can't
 * know. `label-content-name-mismatch` is experimental: a card is named by its title, which its
 * visible text begins with, and not by every field it also shows.
 */
const LEFT_OUT = ["heading-order", "label-content-name-mismatch"]

/** Each rule broken, with the first elements that break it. */
const RUN = `axe.run(document, {
  rules: Object.fromEntries(${JSON.stringify(LEFT_OUT)}.map((id) => [id, { enabled: false }])),
  runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] },
}).then((found) => found.violations.map((v) =>
  v.id + " (" + v.impact + ") " + v.help + " :: " +
  v.nodes.slice(0, 3).map((n) => n.target.join(" ") + " — " + n.failureSummary.split("\\n")[1]).join(" | ")))`

export function axeChecks({ browser, js, script, becomes, open, click }) {
  const audit = async (failures, where) => {
    // Popups fade in: audit once nothing is animating.
    await becomes(() => js("document.getAnimations().length"), 0)
    if (!js("typeof window.axe === 'object'")) script(`${AXE};true`)
    failures.push(...js(RUN).map((violation) => `${where}: ${violation}`))
  }
  const pages = (paths) => async () => {
    const failures = []
    for (const path of paths) {
      await open(path)
      await audit(failures, path)
    }
    assert.deepEqual(failures, [])
  }
  return {
    "axe: the table, grouped, sliced, and with nothing to show": pages([
      "/hybrid",
      "/hybrid?group=status",
      "/hybrid?slice=priority",
      "/hybrid?q=nothing-at-all",
    ]),
    "axe: the board and the roadmap": pages([
      "/hybrid?layout=board",
      "/hybrid?layout=board&group=assignee",
      "/hybrid?layout=roadmap",
      "/hybrid?layout=roadmap&group=status",
    ]),
    "axe: the charts and the dashboard": pages([
      "/hybrid?layout=chart&chart=column&x=status",
      "/hybrid?layout=chart&chart=pie",
      "/hybrid?layout=chart&chart=heatmap",
      "/hybrid?layout=dashboard",
    ]),
    "axe: pages a server sends": pages(["/prisma", "/prisma?layout=board"]),
    "axe: data an application did not choose": pages([
      "/edge",
      "/edge?layout=board&group=assignee",
      "/edge?layout=roadmap",
      "/edge?layout=dashboard",
      "/edge?item=2",
    ]),
    "axe: an item, the menus and the suggestions": async () => {
      const failures = []
      await open("/hybrid?item=1")
      await audit(failures, "item")
      await open("/hybrid")
      click("button", "View")
      await audit(failures, "view menu")
      await open("/hybrid")
      browser("click", "[aria-label$='column options']")
      await audit(failures, "column menu")
      await open("/hybrid")
      browser("click", "[role=combobox]")
      browser("keyboard", "type", "status:")
      await audit(failures, "suggestions")
      assert.deepEqual(failures, [])
    },
  }
}
