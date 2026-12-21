import { expect, test, vi } from "vitest"
import { dateFormat, numberFormat } from "./intl.ts"

test("a formatter is built once for a locale and its options, then reused", () => {
  const made = vi.spyOn(Intl, "DateTimeFormat")
  const first = dateFormat("en-GB", { month: "short", timeZone: "UTC" })
  expect(dateFormat("en-GB", { month: "short", timeZone: "UTC" })).toBe(first)
  expect(made).toHaveBeenCalledTimes(1)
  expect(dateFormat("en-GB", { year: "numeric", timeZone: "UTC" })).not.toBe(first)
  expect(first.format(Date.UTC(2026, 2, 4))).toBe("Mar")
  made.mockRestore()
})

test("numbers too", () => {
  const first = numberFormat("fr", { maximumFractionDigits: 2 })
  expect(numberFormat("fr", { maximumFractionDigits: 2 })).toBe(first)
  expect(numberFormat("en", { maximumFractionDigits: 2 })).not.toBe(first)
})
