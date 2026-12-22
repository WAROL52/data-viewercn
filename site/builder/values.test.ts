import { describe, expect, it } from "vitest"
import { isSafeValue } from "./values"

describe("isSafeValue", () => {
  it("takes what a CSS value is made of", () => {
    for (const value of [
      "#fff",
      "oklch(0.5 0.1 20 / 10%)",
      "var(--a, rgb(0 0 0))",
      '"Inter", system-ui',
      "calc(1rem + 2px)",
    ])
      expect(isSafeValue(value), value).toBe(true)
  })
  it("refuses what would leave its declaration or fetch something", () => {
    for (const value of [
      "a;b",
      "a}b",
      "a{",
      "<",
      "a\\b",
      "url(x)",
      "URL (x)",
      "@import 'x'",
      "rgb(0 0 0",
      "a)(",
      '"Inter',
      "it's",
      "a\nb",
      "/* x",
      "x".repeat(201),
      "image-set('a' 1x)",
    ])
      expect(isSafeValue(value), value).toBe(false)
  })
})
