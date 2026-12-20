/** Where small multiples go, and what a waffle's squares stand for. */
import type { ChartModel } from "../model/chart.ts"

/** The room a small chart takes down the page. */
export const PANEL = 200

export function panelColumns(width: number, count: number): number {
  return Math.max(1, Math.min(count, Math.floor(width / 240)))
}

export function panelRows(width: number, count: number): number {
  return Math.ceil(count / panelColumns(width, count))
}

/** The squares of each slice out of a hundred, the remainders going to the largest. */
export function waffleCells(model: ChartModel): number[] {
  const exact = model.slices.map((s) => s.percent)
  const cells = exact.map(Math.floor)
  const whole = model.total > 0 ? 100 : 0
  const left = whole - cells.reduce((a, b) => a + b, 0)
  exact
    .map((value, i) => ({ i, rest: value - Math.floor(value) }))
    .sort((a, b) => b.rest - a.rest)
    .slice(0, left)
    .forEach(({ i }) => {
      cells[i] = (cells[i] as number) + 1
    })
  return cells
}

/** The months that have a day to show, in order. */
export const monthsOf = (model: ChartModel): string[] => [
  ...new Set(model.categories.map((c) => c.key.slice(0, 7))),
]
