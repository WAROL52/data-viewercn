/**
 * What the builder and its preview say to each other (`postMessage`). Versioned: a page kept open
 * across a deployment must not be fed what it can't read.
 */
import { z } from "zod"
import { previewCss } from "./generate/css"
import type { Mode } from "./registry"
import { type BuilderState, DEFAULTS, overrides, type Theme } from "./state"

export const PROTOCOL = 1
export const VIEWS = ["table", "board", "roadmap", "chart", "dashboard"] as const
export type View = (typeof VIEWS)[number]

const config = z.object({
  source: z.literal("dv-builder"),
  version: z.literal(PROTOCOL),
  mode: z.enum(["light", "dark"]),
  view: z.enum(VIEWS),
  css: z.string(),
  locale: z.string(),
  messages: z.record(z.string(), z.string()),
})
export type Config = z.infer<typeof config>

const ready = z.object({ source: z.literal("dv-preview"), version: z.literal(PROTOCOL) })

export const configMessage = (
  state: BuilderState,
  mode: Mode,
  view: View,
  base: Theme = DEFAULTS,
): Config => ({
  source: "dv-builder",
  version: PROTOCOL,
  mode,
  view,
  css: previewCss(state, mode, base),
  locale: state.locale,
  messages: { ...overrides(state) },
})

export const readyMessage = (): z.infer<typeof ready> => ({
  source: "dv-preview",
  version: PROTOCOL,
})

export const readConfig = (data: unknown): Config | undefined => config.safeParse(data).data

export const readReady = (data: unknown): boolean => ready.safeParse(data).success
