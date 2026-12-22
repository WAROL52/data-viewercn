/** The themes that don't pass WCAG 2.2: 4.5:1 for text, 3:1 for what shows a control. */
import { type Color, contrastRatio, over, parseColor } from "../lib/color"
import { type Mode, SETTINGS } from "./registry"
import { type BuilderState, effective, importedTheme } from "./state"

export interface ContrastWarning {
  id: string
  against: string
  mode: Mode
  ratio: number
  min: number
}

const PAGE: Record<Mode, Color> = {
  light: { r: 1, g: 1, b: 1, a: 1 },
  dark: { r: 0, g: 0, b: 0, a: 1 },
}

const byVariable = new Map(
  SETTINGS.flatMap((s) => (s.variable ? [[s.variable as string, s.id]] : [])),
)

/** A color as written, `var()` followed through the theme. */
export function resolveColor(
  state: BuilderState,
  value: string,
  mode: Mode,
  depth = 0,
): Color | undefined {
  const call = /^var\(\s*(--[\w-]+)\s*(?:,(.*))?\)$/.exec(value.trim())
  if (!call) return parseColor(value)
  const id = byVariable.get(call[1] as string)
  const imported = importedTheme(state)
  const name = call[1] as string
  // A setting's variable, else one of the application's own, else the fallback.
  const next = id
    ? effective(state, id, mode)
    : ((mode === "dark" ? imported.dark[name] : undefined) ?? imported.light[name] ?? call[2])
  return next === undefined || depth > 8 ? undefined : resolveColor(state, next, mode, depth + 1)
}

export function checkContrasts(state: BuilderState): ContrastWarning[] {
  const color = (id: string, mode: Mode) => resolveColor(state, effective(state, id, mode), mode)
  return SETTINGS.flatMap((s) =>
    (s.contrast ?? []).flatMap(({ with: against, min }) =>
      (["light", "dark"] as const).flatMap((mode) => {
        const front = color(s.id, mode)
        const back = color(against, mode)
        if (!front || !back) return []
        const ratio = contrastRatio(front, over(back, PAGE[mode]))
        return ratio < min ? [{ id: s.id, against, mode, ratio, min }] : []
      }),
    ),
  )
}
