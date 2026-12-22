/**
 * Reads the stylesheet an application already has: its two themes, the rules the builder knows, and
 * what it could not read, which is said rather than lost. Only declarations are read; nothing is run.
 */
import { SETTINGS } from "./registry"
import type { Mode } from "./registry/types"
import { isSafeValue } from "./values"

export interface ImportedTheme extends Record<Mode, Record<string, string>> {
  /** Declarations of rules the registry has settings for, by selector. */
  rules: Record<string, Record<string, string>>
  /** Selectors and at-rules that say nothing the builder reads. */
  ignored: string[]
  /** Variables whose value can't be put back in a stylesheet. */
  refused: string[]
}

interface Block {
  head: string
  body: string
}

/** Comments out, strings left as they are. */
const uncommented = (css: string): string =>
  css.replace(/("(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*')|\/\*[\s\S]*?(?:\*\/|$)/g, "$1")

/** The declarations and the blocks of one level: `{`, `}` and `;` inside strings don't count. */
function split(css: string): { declarations: string[]; blocks: Block[] } {
  const declarations: string[] = []
  const blocks: Block[] = []
  let start = 0
  let head = ""
  let depth = 0
  let paren = 0
  let quote = ""
  for (let i = 0; i < css.length; i++) {
    const c = css[i] as string
    if (quote) {
      if (c === "\\") i++
      else if (c === quote || c === "\n") quote = ""
    } else if (c === '"' || c === "'") quote = c
    else if (c === "(") paren++
    else if (c === ")") paren = Math.max(0, paren - 1)
    else if (c === "{") {
      if (depth++ === 0) {
        head = css.slice(start, i).trim()
        start = i + 1
      }
    } else if (c === "}" && depth > 0) {
      if (--depth === 0) {
        blocks.push({ head, body: css.slice(start, i) })
        start = i + 1
      }
    } else if (c === ";" && depth === 0 && paren === 0) {
      declarations.push(css.slice(start, i))
      start = i + 1
    }
  }
  const rest = css.slice(start)
  // What is left open is read as if it were closed.
  if (depth > 0) blocks.push({ head, body: rest })
  else declarations.push(rest)
  return { declarations, blocks }
}

const declaration = (text: string): [string, string] | undefined => {
  const match = /^\s*(--[\w-]+|[a-z-]+)\s*:\s*([\s\S]*?)\s*(?:!important\s*)?$/.exec(text)
  return match?.[2] ? [match[1] as string, match[2]] : undefined
}

const LIGHT = /^(:root|html|:host)$/
const DARK = /^((:root|html)?(\.dark|\[data-theme=["']?dark["']?\])|:root:where\(\.dark\))$/

/** The rules of the registry's settings that aren't the theme's. */
const KNOWN_RULES = new Set(SETTINGS.flatMap((s) => (s.selector ? [s.selector] : [])))

export function parseTheme(css: string): ImportedTheme {
  const theme: ImportedTheme = { light: {}, dark: {}, rules: {}, ignored: [], refused: [] }

  const take = (target: Record<string, string>, declarations: string[], wanted: RegExp) => {
    for (const text of declarations) {
      const [property, value] = declaration(text) ?? []
      if (!property || !value || !wanted.test(property)) continue
      if (isSafeValue(value)) target[property] = value
      else theme.refused.push(property)
    }
  }

  const read = (source: string, within: Mode | undefined) => {
    const { declarations, blocks } = split(source)
    // Declarations pasted alone, without their rule, are the light theme's.
    take(theme[within ?? "light"], declarations, /^--/)
    for (const { head, body } of blocks) {
      if (head.startsWith("@layer")) read(body, within)
      else if (/^@media[^{]*prefers-color-scheme:\s*dark/.test(head)) read(body, "dark")
      else if (head.startsWith("@")) theme.ignored.push(head)
      else {
        const selectors = head.split(",").map((s) => s.trim())
        const mode = selectors.every((s) => DARK.test(s))
          ? "dark"
          : selectors.every((s) => LIGHT.test(s))
            ? (within ?? "light")
            : undefined
        const inner = split(body).declarations
        if (mode) take(theme[mode], inner, /^--/)
        else if (KNOWN_RULES.has(head)) {
          theme.rules[head] ??= {}
          take(theme.rules[head], inner, head === "body" ? /^font-family$/ : /^--/)
        } else theme.ignored.push(head || "{ }")
      }
    }
  }

  read(uncommented(css), undefined)
  return theme
}
