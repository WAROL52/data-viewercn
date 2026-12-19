/** Installs a jsdom window on globalThis so `@ui-sdk/core/testing` can mount primitives under node --test. */
import { JSDOM } from "jsdom"

const dom = new JSDOM("<!doctype html><html><body></body></html>", {
  url: "http://localhost/",
  pretendToBeVisual: true,
})
const win = dom.window as unknown as Record<string, unknown>
for (const key of Object.getOwnPropertyNames(dom.window)) {
  if (key in globalThis || key.startsWith("_")) continue
  Object.defineProperty(globalThis, key, { value: win[key], configurable: true, writable: true })
}
Object.defineProperty(globalThis, "window", { value: dom.window, configurable: true })
Object.defineProperty(globalThis, "document", { value: dom.window.document, configurable: true })
Object.defineProperty(globalThis, "navigator", { value: dom.window.navigator, configurable: true })
;(globalThis as { __UI_SDK_STRICT__?: boolean }).__UI_SDK_STRICT__ = true
