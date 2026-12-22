/**
 * A value goes into a stylesheet, and may come from a link someone else made: it must stay inside
 * its declaration and fetch nothing.
 */
const FETCHES = /url\s*\(|image-set\s*\(|@import/i
const ESCAPES = /[;{}<>\\\n\r]|\/\*/

const balanced = (value: string): boolean => {
  let depth = 0
  for (const character of value) {
    if (character === "(") depth++
    if (character === ")" && --depth < 0) return false
  }
  return depth === 0 && [/"/g, /'/g].every((quote) => (value.match(quote)?.length ?? 0) % 2 === 0)
}

export const isSafeValue = (value: string): boolean =>
  value.length <= 200 && !ESCAPES.test(value) && !FETCHES.test(value) && balanced(value)
