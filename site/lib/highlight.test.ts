import dark from "shiki/themes/github-dark-default.mjs"
import light from "shiki/themes/github-light-default.mjs"
import { describe, expect, it } from "vitest"
import { contrastRatio, parseColor } from "./color"
import { highlight, LANGUAGES, REPLACED } from "./highlight"

const text = (html: string): string =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")

describe("highlight", () => {
  it("colors each language for both themes, without a color of its own", async () => {
    const samples = {
      bash: "pnpm dlx shadcn@latest add x",
      css: ":root { --a: #fff; }",
      json: '{ "a": 1 }',
      sql: 'CREATE INDEX ON "Ticket" (project, id);',
      ts: "const a: number = 1",
      tsx: '<DataViewer locale="fr" />',
    }
    expect(Object.keys(samples).sort()).toEqual([...LANGUAGES].sort())
    for (const lang of LANGUAGES) {
      const html = await highlight(samples[lang], lang)
      expect(html).toContain("--shiki-light:")
      expect(html).toContain("--shiki-dark:")
      expect(html).not.toMatch(/style="[^"]*(^|;)color:/)
      expect(text(html)).toBe(samples[lang])
    }
  })

  it("is reached from the keyboard, as it may scroll sideways", async () => {
    expect(await highlight("a", "ts")).toContain('tabindex="0"')
  })

  it("marks the lines asked for, counted from one", async () => {
    const html = await highlight("a\nb\nc", "css", { mark: [2] })
    expect(html.match(/class="line( marked)?"/g)).toEqual([
      'class="line"',
      'class="line marked"',
      'class="line"',
    ])
  })

  // The site paints a block on its muted surface: GitHub's two, in playground/app/globals.css.
  it.each([
    ["light", light, "#f6f8fa"],
    ["dark", dark, "#151b23"],
  ])("has every %s color readable on the block's surface (4.5:1)", (_, theme, surface) => {
    const background = parseColor(surface)
    const colors = [
      theme.colors?.["editor.foreground"],
      ...(theme.tokenColors ?? []).map((t) => t.settings.foreground),
    ]
    const weak = colors.filter((value) => {
      const color = value ? parseColor(value) : undefined
      return color && background && contrastRatio(color, background) < 4.5
    })
    expect(
      weak.filter((color) => !OWN_SURFACE.includes(color as string) && !REPLACED[color as string]),
    ).toEqual([])
  })

  it("paints a comment with the readable color", async () => {
    const html = await highlight("/* a */", "css")
    for (const [from, to] of Object.entries(REPLACED)) {
      expect(html.toLowerCase()).not.toContain(from)
      expect(html.toLowerCase()).toContain(to)
    }
  })
})

/** Colors the theme only paints over a background of their own, in languages we don't show. */
const OWN_SURFACE = ["#f6f8fa", "#eaeef2", "#161b22"]
