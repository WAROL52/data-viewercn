/** Shared test helpers for the React adapter: a jsdom document, events and sample data. */
import { JSDOM } from "jsdom"

const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
  url: "http://localhost/",
})
const g = globalThis as Record<string, unknown>
for (const key of [
  "window",
  "document",
  "navigator",
  "HTMLElement",
  "HTMLFormElement",
  "HTMLInputElement",
  "HTMLSelectElement",
  "FormData",
  "Event",
  "MouseEvent",
  "KeyboardEvent",
  "Node",
  "DocumentFragment",
]) {
  if (key === "navigator")
    Object.defineProperty(globalThis, "navigator", {
      value: dom.window.navigator,
      configurable: true,
    })
  else
    g[key] =
      key === "window"
        ? dom.window
        : key === "document"
          ? dom.window.document
          : (dom.window as unknown as Record<string, unknown>)[key]
}
g.IS_REACT_ACT_ENVIRONMENT = true

const { act } = await import("react")
const { createRoot } = await import("react-dom/client")

export { act }

import type { ReactElement } from "react"

export const win = dom.window as unknown as Window & typeof globalThis

export function render(element: ReactElement) {
  const container = dom.window.document.createElement("div")
  dom.window.document.body.append(container)
  const root = createRoot(container)
  act(() => root.render(element))
  return {
    container,
    rerender: (next: ReactElement) => act(() => root.render(next)),
    unmount: () => {
      act(() => root.unmount())
      container.remove()
    },
  }
}

export const q = (root: ParentNode, selector: string): HTMLElement => {
  const el = root.querySelector(selector)
  if (!el) throw new Error(`No element for ${selector}`)
  return el as HTMLElement
}
export const qa = (root: ParentNode, selector: string): HTMLElement[] =>
  [...root.querySelectorAll(selector)] as HTMLElement[]
export const byText = (root: ParentNode, selector: string, text: string): HTMLElement => {
  const el = qa(root, selector).find((e) => e.textContent?.includes(text))
  if (!el) throw new Error(`No ${selector} with text ${text}`)
  return el
}

export function click(el: Element, init: MouseEventInit = {}): MouseEvent {
  const event = new win.MouseEvent("click", { bubbles: true, cancelable: true, ...init })
  act(() => void el.dispatchEvent(event))
  return event
}
export function setValue(el: Element, value: string): void {
  const proto =
    el instanceof win.HTMLSelectElement
      ? win.HTMLSelectElement.prototype
      : el instanceof win.HTMLTextAreaElement
        ? win.HTMLTextAreaElement.prototype
        : win.HTMLInputElement.prototype
  const setter = Object.getOwnPropertyDescriptor(proto, "value")?.set as (v: string) => void
  act(() => {
    setter.call(el, value)
    el.dispatchEvent(
      new win.Event(el instanceof win.HTMLSelectElement ? "change" : "input", { bubbles: true }),
    )
  })
}
export function check(el: Element): void {
  act(() => void (el as HTMLInputElement).click())
}
export function submit(form: Element): Event {
  const event = new win.Event("submit", { bubbles: true, cancelable: true })
  act(() => void form.dispatchEvent(event))
  return event
}
export function press(el: Element, key: string, init: KeyboardEventInit = {}): void {
  act(
    () =>
      void el.dispatchEvent(
        new win.KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init }),
      ),
  )
}
export function blur(el: Element): void {
  act(() => void el.dispatchEvent(new win.Event("focusout", { bubbles: true })))
}
export function drag(el: Element, type: string, data = ""): void {
  const event = new win.Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, "dataTransfer", {
    value: { getData: () => data, setData: () => undefined, effectAllowed: "" },
  })
  act(() => void el.dispatchEvent(event))
}
export function pointer(el: Element | Document, type: string, clientX: number): void {
  const event = new win.MouseEvent(type, { bubbles: true, clientX })
  act(() => void el.dispatchEvent(event))
}
export function width(el: Element, w: number): void {
  el.getBoundingClientRect = () => ({
    width: w,
    left: 0,
    top: 0,
    right: w,
    bottom: 0,
    height: 0,
    x: 0,
    y: 0,
    toJSON: () => ({}),
  })
}

import { defineFields, field, type Item } from "../core/fields.ts"

export const fields = defineFields({
  title: field.text({ label: "Title" }),
  status: field.select(
    [{ value: "todo", label: "To do", color: "#c33" }, { value: "doing" }, { value: "done" }],
    { label: "Status" },
  ),
  team: field.select([{ value: "a" }, { value: "b" }]),
  points: field.number({ label: "Points" }),
  start: field.date({ label: "Start" }),
  end: field.date({ label: "End" }),
  done: field.boolean({ editable: true }),
})
export const items: Item[] = [
  {
    id: 1,
    title: "Login page",
    status: "todo",
    team: "a",
    points: 3,
    start: "2026-03-01",
    end: "2026-03-10",
    done: false,
  },
  {
    id: 2,
    title: "Cart bug",
    status: "doing",
    team: "b",
    points: 5,
    start: "2026-03-05",
    end: "2026-03-20",
    done: false,
  },
  {
    id: 3,
    title: "Docs",
    status: "done",
    team: "a",
    points: 1,
    start: "2026-02-01",
    end: "2026-02-10",
    done: true,
  },
  { id: 4, title: "Idea", status: "", team: "", points: null, start: null, end: null, done: false },
]

/** Lets pending promises (store calls) settle inside React's act. */
export async function flush(): Promise<void> {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}
