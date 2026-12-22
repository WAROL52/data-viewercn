import { describe, expect, it } from "vitest"
import { parseTheme } from "./theme-import"

const SHADCN = `
@import "tailwindcss";
@custom-variant dark (&:is(.dark *));
/* a comment with a { brace } and a ; */
:root {
  --radius: 0.625rem;
  --primary: oklch(0.6 0.2 30);
  --brand: #123456; /* kept */
  --primary-foreground: var(--brand, hsl(0 0% 100%));
  color-scheme: light;
}
.dark { --primary: #abcdef }
@theme inline { --color-primary: var(--primary); }
@layer base {
  * { @apply border-border; }
  .x::before { content: "} { ; \\" /* not a comment"; }
  body { font-family: "Inter Var", sans-serif; @apply bg-background; }
}
[data-slot="roadmap"] { --dv-row-height: 3rem; }
`

describe("parseTheme", () => {
  it("reads both modes, the unknown variables, and the rules the registry knows", () => {
    const theme = parseTheme(SHADCN)
    expect(theme.light).toEqual({
      "--radius": "0.625rem",
      "--primary": "oklch(0.6 0.2 30)",
      "--brand": "#123456",
      "--primary-foreground": "var(--brand, hsl(0 0% 100%))",
    })
    expect(theme.dark).toEqual({ "--primary": "#abcdef" })
    expect(theme.rules).toEqual({
      body: { "font-family": '"Inter Var", sans-serif' },
      '[data-slot="roadmap"]': { "--dv-row-height": "3rem" },
    })
    expect(theme.ignored).toEqual(["@theme inline", "*", ".x::before"])
    expect(theme.refused).toEqual([])
  })

  it("knows the other ways of writing the two modes", () => {
    const css = `
      html, :host { --a: 1px }
      :root.dark { --a: 2px }
      [data-theme="dark"] { --b: 3px }
      @media (prefers-color-scheme: dark) { :root { --c: 4px } }
      @media (min-width: 40rem) { :root { --d: 5px } }
      .card { --e: 6px }
      @supports (color: red) { .x { color: red } }
      @font-face { font-family: x }
    `
    const theme = parseTheme(css)
    expect(theme.light).toEqual({ "--a": "1px" })
    expect(theme.dark).toEqual({ "--a": "2px", "--b": "3px", "--c": "4px" })
    expect(theme.ignored).toEqual([
      "@media (min-width: 40rem)",
      ".card",
      "@supports (color: red)",
      "@font-face",
    ])
  })

  it("reads bare declarations as the light theme's", () => {
    expect(parseTheme("--primary: red; --ring: blue").light).toEqual({
      "--primary": "red",
      "--ring": "blue",
    })
  })

  it("refuses the values that could not be put back in a stylesheet", () => {
    const theme = parseTheme(":root { --a: url(x.png); --b: ok; color: red }")
    expect(theme.light).toEqual({ "--b": "ok" })
    expect(theme.refused).toEqual(["--a"])
  })

  it("survives what is not finished", () => {
    for (const css of [
      "",
      "}",
      ":root {",
      ':root { --a: "x',
      "/* open",
      ":root { --a }",
      "@import url(x);",
      "a: (",
      "{ --a: 1 }",
    ])
      expect(() => parseTheme(css)).not.toThrow()
    expect(parseTheme(":root { --a: 1; --b: 2").light).toEqual({ "--a": "1", "--b": "2" })
  })
})
