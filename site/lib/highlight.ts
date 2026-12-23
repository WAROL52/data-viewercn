/**
 * The colors of a block of code (Shiki), with the few languages the site shows. A page colors its
 * blocks while it is built; the builder loads this module in the browser when it first needs it.
 * The HTML carries both themes as CSS variables, and the stylesheet picks one.
 */
import { createHighlighterCore, type HighlighterCore } from "shiki/core"
import { createJavaScriptRegexEngine } from "shiki/engine/javascript"
import bash from "shiki/langs/bash.mjs"
import css from "shiki/langs/css.mjs"
import json from "shiki/langs/json.mjs"
import sql from "shiki/langs/sql.mjs"
import tsx from "shiki/langs/tsx.mjs"
import ts from "shiki/langs/typescript.mjs"
import dark from "shiki/themes/github-dark-default.mjs"
import light from "shiki/themes/github-light-default.mjs"

export const LANGUAGES = ["bash", "css", "json", "sql", "ts", "tsx"] as const
export type Language = (typeof LANGUAGES)[number]

export interface HighlightOptions {
  /** Lines to set apart, counted from one. */
  mark?: readonly number[]
}

/** The theme's comments are under 4.5:1 on the site's muted surface: GitHub's muted gray is not. */
export const REPLACED: Record<string, string> = { "#6e7781": "#59636e" }

let highlighter: Promise<HighlighterCore> | undefined

export async function highlight(
  code: string,
  lang: Language,
  { mark = [] }: HighlightOptions = {},
): Promise<string> {
  highlighter ??= createHighlighterCore({
    themes: [light, dark],
    langs: [bash, css, json, sql, tsx, ts],
    engine: createJavaScriptRegexEngine(),
  })
  return (await highlighter).codeToHtml(code, {
    lang,
    themes: { light: "github-light-default", dark: "github-dark-default" },
    colorReplacements: { "github-light-default": REPLACED },
    defaultColor: false,
    transformers: [
      {
        line(node, line) {
          if (mark.includes(line)) this.addClassToHast(node, "marked")
        },
      },
    ],
  })
}
