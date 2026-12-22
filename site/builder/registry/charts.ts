/** The colors of the charts, read from the package: its palette and its scales. */
import { CHART_COLORS, NEUTRAL } from "../../../src/model/chart"
import { SCALE } from "../../../src/react/chart-variants"
import type { GroupId, Setting } from "./types"

const color = (
  group: GroupId,
  name: string,
  label: string,
  light: string,
  dark: string,
  help?: string,
): Setting => ({
  id: name,
  group,
  control: "color",
  label,
  variable: `--${name}`,
  themed: true,
  defaults: { light, dark },
  ...(help ? { help } : {}),
})

/** `var(--chart-1, light-dark(#257de0, #338ced))`: the variable and its two defaults. */
const written = (value: string, label: string): Setting => {
  const [, name, light, dark] = /var\(--([\w-]+), light-dark\((#\w+), (#\w+)\)\)/.exec(
    value,
  ) as RegExpExecArray
  return color("palette", name as string, label, light as string, dark as string)
}

const scale = (name: string, label: string, value: string, help?: string): Setting =>
  color("scale", name, label, value, value, help)

export const PALETTE: Setting[] = [
  ...CHART_COLORS.map((value, i) => written(value, `Série ${i + 1}`)),
  written(NEUTRAL, "Aucune valeur"),
]

export const SCALES: Setting[] = [
  scale("chart-heat-low", "Chaleur : peu", SCALE.heat[0], "Cartes de chaleur et calendrier."),
  scale("chart-heat-high", "Chaleur : beaucoup", SCALE.heat[1]),
  scale("chart-green-low", "Style vert : peu", SCALE.green[0]),
  scale("chart-green-high", "Style vert : beaucoup", SCALE.green[1]),
  scale("chart-warm-low", "Style chaud : peu", SCALE.warm[0]),
  scale("chart-warm-high", "Style chaud : beaucoup", SCALE.warm[1]),
  scale("chart-bad", "Jauge : mauvaise zone", SCALE.zones[0]),
  scale("chart-warn", "Jauge : zone moyenne", SCALE.zones[1]),
  scale("chart-good", "Jauge : bonne zone", SCALE.zones[2]),
]
