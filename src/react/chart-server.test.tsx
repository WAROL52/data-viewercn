import { renderToString } from "react-dom/server"
import { expect, test, vi } from "vitest"
import { createTranslator } from "../model/i18n.ts"
import { resolveChart } from "../model/state.ts"

const fields = { status: { type: "select" } } as const

test("the server writes the drawing, with the texts of the data escaped", {
  timeout: 90_000,
}, async () => {
  // As on a server: the library is asked for as soon as the chart's module is read.
  vi.stubGlobal("window", undefined)
  const { ChartBlock } = await import("./chart.tsx")
  await import("./chart-engine.ts")
  const html = renderToString(
    <ChartBlock
      items={[{ id: 1, status: "<img src=x>" }]}
      fields={fields}
      config={resolveChart({}, fields)}
      t={createTranslator()}
      locale="en"
    />,
  )
  vi.unstubAllGlobals()
  expect(html).toContain("<svg")
  expect(html).toContain("&lt;img")
  expect(html).not.toContain("<img")
  expect(html).toContain('data-slot="chart-mark"')
})
