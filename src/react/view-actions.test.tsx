import { act, fireEvent, render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { useState } from "react"
import { afterEach, expect, test, vi } from "vitest"
import { type DashboardDef, defaultDashboard } from "../model/dashboard.ts"
import { field } from "../model/fields.ts"
import { Harness } from "./harness.tsx"
import { CopyLink, DashboardMenu, ExportMenu, FullScreen } from "./view-actions.tsx"

const fields = {
  title: field.text({ label: "Title" }),
  status: field.select([{ value: "todo", label: "To do" }, { value: "done" }]),
}
const items = [
  { id: 1, title: "Login", status: "todo" },
  { id: 2, title: "Cart", status: "done" },
]

afterEach(() => {
  vi.restoreAllMocks()
  Reflect.deleteProperty(document.documentElement, "requestFullscreen")
  Reflect.deleteProperty(document, "exitFullscreen")
  Reflect.deleteProperty(document, "fullscreenElement")
})

/** What was downloaded: the name of each file and its text. */
function downloads() {
  const files: [string, string][] = []
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    files.push([this.download, decodeURIComponent(this.href.slice(this.href.indexOf(",") + 1))])
  })
  return files
}

const inViewer = (children: React.ReactNode, search = "") =>
  render(
    <Harness fields={fields} items={items} search={search}>
      {children}
    </Harness>,
  )

test("the link of the view is copied, and says so for a moment", async () => {
  const user = userEvent.setup()
  const write = vi.spyOn(navigator.clipboard, "writeText")
  inViewer(<CopyLink />)
  await user.click(screen.getByRole("button", { name: "Copy link" }))
  expect(write).toHaveBeenCalledWith(window.location.href)
  expect(screen.getByRole("status").textContent).toBe("Link copied")
  await act(() => new Promise((done) => setTimeout(done, 2100)))
  expect(screen.getByRole("status").textContent).toBe("")
})

test("a link that can't be copied is said, and an app can give its own", async () => {
  const user = userEvent.setup()
  const write = vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(new Error("denied"))
  inViewer(<CopyLink url={() => "https://example.test/v/1"} />)
  await user.click(screen.getByRole("button", { name: "Copy link" }))
  expect(write).toHaveBeenCalledWith("https://example.test/v/1")
  expect(screen.getByRole("status").textContent).toBe("The link couldn't be copied")
})

test("the items in view are downloaded, with the columns of the view", async () => {
  const user = userEvent.setup()
  const files = downloads()
  inViewer(<ExportMenu name="issues" />, "q=status%3Atodo")
  await user.click(screen.getByRole("button", { name: "Export" }))
  await user.click(await screen.findByRole("menuitem", { name: "CSV" }))
  await user.click(screen.getByRole("button", { name: "Export" }))
  await user.click(await screen.findByRole("menuitem", { name: "JSON" }))
  expect(files.map(([name]) => name)).toEqual(["issues.csv", "issues.json"])
  // A byte order mark, so that a spreadsheet reads the accents.
  expect(files[0]?.[1]).toBe("\u{FEFF}Title,status\r\nLogin,To do")
  expect(JSON.parse(files[1]?.[1] ?? "")).toEqual([{ id: 1, title: "Login", status: "todo" }])
})

test("full screen covers the page with the viewer, and gives it back", async () => {
  const user = userEvent.setup()
  const enter = vi.fn(() => Promise.resolve())
  const exit = vi.fn(() => Promise.resolve())
  const screenOf = { current: null as Element | null }
  Object.assign(document.documentElement, { requestFullscreen: enter })
  Object.assign(document, { exitFullscreen: exit })
  Object.defineProperty(document, "fullscreenElement", {
    configurable: true,
    get: () => screenOf.current,
  })
  const scroll = vi.spyOn(window, "scrollTo").mockImplementation(() => {})
  inViewer(<FullScreen />)
  const viewer = screen.getByRole("region", { name: "Issues" })
  await user.click(screen.getByRole("button", { name: "Full screen" }))
  expect(enter).toHaveBeenCalled()
  expect(scroll).toHaveBeenCalledWith(0, 0)
  expect(viewer.hasAttribute("data-full")).toBe(true)
  screenOf.current = document.documentElement
  await user.click(screen.getByRole("button", { name: "Exit full screen" }))
  expect(exit).toHaveBeenCalled()
  expect(viewer.hasAttribute("data-full")).toBe(false)
  // Escape leaves the screen's own full screen: the viewer follows.
  screenOf.current = null
  await user.click(screen.getByRole("button", { name: "Full screen" }))
  act(() => {
    screenOf.current = document.documentElement
    document.dispatchEvent(new Event("fullscreenchange"))
  })
  expect(viewer.hasAttribute("data-full")).toBe(true)
  act(() => {
    screenOf.current = null
    document.dispatchEvent(new Event("fullscreenchange"))
  })
  expect(viewer.hasAttribute("data-full")).toBe(false)
})

test("without a full screen of its own, the viewer still covers the page", async () => {
  const user = userEvent.setup()
  vi.spyOn(window, "scrollTo").mockImplementation(() => {})
  const view = inViewer(<FullScreen />)
  const viewer = screen.getByRole("region", { name: "Issues" })
  await user.click(screen.getByRole("button", { name: "Full screen" }))
  expect(viewer.hasAttribute("data-full")).toBe(true)
  await user.click(screen.getByRole("button", { name: "Exit full screen" }))
  // A screen that refuses is left alone.
  Object.assign(document.documentElement, {
    requestFullscreen: () => Promise.reject(new Error("no")),
  })
  await user.click(screen.getByRole("button", { name: "Full screen" }))
  expect(viewer.hasAttribute("data-full")).toBe(true)
  view.unmount()
  expect(viewer.hasAttribute("data-full")).toBe(false)
})

let latest: DashboardDef
const one: DashboardDef = {
  sections: [{ id: "a", layout: "full", height: "m" }],
  blocks: [{ id: "n", kind: "text", title: "Note", section: "a", slot: 0, text: "Hi" }],
}

function Kept() {
  const [value, setValue] = useState(one)
  latest = value
  return <DashboardMenu value={value} onValueChange={setValue} />
}

async function dashboardMenu() {
  const user = userEvent.setup()
  inViewer(<Kept />, "layout=dashboard")
  const pick = async (item: string) => {
    await user.click(screen.getByRole("button", { name: "Dashboard options" }))
    await user.click(await screen.findByRole("menuitem", { name: item }))
  }
  return { user, pick }
}

const file = (text: string) => new File([text], "dashboard.json", { type: "application/json" })

test("a dashboard is reset to the one given, once confirmed", async () => {
  const { user, pick } = await dashboardMenu()
  await user.click(screen.getByRole("button", { name: "Dashboard options" }))
  const reset = await screen.findByRole("menuitem", { name: "Reset dashboard" })
  expect(reset.getAttribute("data-agent-confirm")).toBe(
    "The current dashboard will be lost. Export it first to keep it.",
  )
  await user.keyboard("{Escape}")
  await pick("Reset dashboard")
  await user.click(await screen.findByRole("button", { name: "Cancel" }))
  expect(latest).toEqual(one)
  await pick("Reset dashboard")
  await user.click(await screen.findByRole("button", { name: "Reset" }))
  expect(latest).toEqual(defaultDashboard())
})

test("a dashboard goes to a file and comes back, once confirmed", async () => {
  const files = downloads()
  const { user, pick } = await dashboardMenu()
  await pick("Export dashboard")
  expect(files[0]?.[0]).toBe("dashboard.json")
  expect(JSON.parse(files[0]?.[1] ?? "")).toEqual(one)
  const other = defaultDashboard()
  const input = document.querySelector("input[type=file]") as HTMLInputElement
  const opened = vi.spyOn(input, "click").mockImplementation(() => {})
  await pick("Import dashboard")
  expect(opened).toHaveBeenCalled()
  await user.upload(input, file(JSON.stringify(other)))
  await user.click(await screen.findByRole("button", { name: "Replace" }))
  expect(latest).toEqual(other)
  // The same file can be taken again.
  expect(input.value).toBe("")
})

test("a file with no dashboard in it changes nothing and says so", async () => {
  const { user } = await dashboardMenu()
  const input = document.querySelector("input[type=file]") as HTMLInputElement
  await user.upload(input, file("not one"))
  expect((await screen.findByRole("alert")).textContent).toBe("This file holds no dashboard")
  expect(latest).toEqual(one)
  // Choosing nothing says nothing.
  fireEvent.change(input, { target: { files: [] } })
  expect(latest).toEqual(one)
})

test("away from the dashboard, its options are not offered", () => {
  inViewer(<Kept />)
  expect(screen.queryByRole("button", { name: "Dashboard options" }) === null).toBe(true)
})
