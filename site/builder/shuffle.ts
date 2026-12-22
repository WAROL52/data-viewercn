/** A coherent look drawn at random: `random` is `Math.random`, or a test's. */
import { type Choices, DEFAULT_CHOICES, OPTIONS } from "./choices"
import { type BuilderState, choose } from "./state"
import { style } from "./styles"

export function shuffle(state: BuilderState, random: () => number = Math.random): BuilderState {
  const pick = (from: readonly string[]): string =>
    from[Math.floor(random() * from.length)] as string
  /** Most draws keep the default: a look, not noise. */
  const sometimes = (from: readonly string[], chance: number): string =>
    random() < chance ? pick(from) : ""

  const look = pick(OPTIONS.style)
  const baseColor = pick(OPTIONS.baseColor)
  const accent = pick(OPTIONS.accent)
  const signature = style(look)?.font !== undefined
  const choices: Choices = {
    ...DEFAULT_CHOICES,
    style: look,
    baseColor,
    accent,
    chart: sometimes([accent || baseColor], 0.6),
    font: signature ? "" : sometimes(OPTIONS.font, 0.5),
    heading: signature ? "" : sometimes(OPTIONS.heading, 0.3),
    radius: sometimes(OPTIONS.radius, 0.3),
  }
  return (Object.keys(choices) as (keyof Choices)[]).reduce(
    (next, key) => choose(next, key, choices[key]),
    state,
  )
}
