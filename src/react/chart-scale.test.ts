import { expect, test } from "vitest"
import { readScale, SCALE } from "./chart-variants"

test("the graded colors and the zones are those the stylesheet sets, the default ones otherwise", () => {
  const element = document.createElement("div")
  document.body.append(element)
  expect(readScale(element)).toEqual(SCALE)
  element.style.setProperty("--chart-heat-low", "#ffffff")
  element.style.setProperty("--chart-heat-high", "#000000")
  element.style.setProperty("--chart-green-low", "#111111")
  element.style.setProperty("--chart-green-high", "#222222")
  element.style.setProperty("--chart-warm-low", "#333333")
  element.style.setProperty("--chart-warm-high", "#444444")
  element.style.setProperty("--chart-bad", "#555555")
  element.style.setProperty("--chart-warn", "#666666")
  element.style.setProperty("--chart-good", "#777777")
  expect(readScale(element)).toEqual({
    heat: ["#ffffff", "#000000"],
    green: ["#111111", "#222222"],
    warm: ["#333333", "#444444"],
    zones: ["#555555", "#666666", "#777777"],
  })
  element.remove()
})
