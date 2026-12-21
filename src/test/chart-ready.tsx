import { cleanup, render, waitFor } from "@testing-library/react"
import { createTranslator } from "../model/i18n.ts"
import { resolveChart } from "../model/state.ts"
import { ChartBlock } from "../react/chart.tsx"

/** The drawing is loaded on demand: once it has been, the charts that follow render at once. */
export async function chartReady(): Promise<void> {
  const fields = { status: { type: "select" } } as const
  const { container } = render(
    <ChartBlock
      items={[{ id: 1, status: "a" }]}
      fields={fields}
      config={resolveChart({}, fields)}
      t={createTranslator()}
      locale="en"
    />,
  )
  await waitFor(
    () => {
      if (!container.querySelector('[data-slot="chart-drawing"] svg')) throw new Error("loading")
    },
    { timeout: 60_000 },
  )
  cleanup()
}
