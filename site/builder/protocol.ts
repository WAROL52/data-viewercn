/**
 * What the builder and its preview say to each other (`postMessage`). Versioned: a page kept open
 * across a deployment must not be fed what it can't read.
 */
import { z } from "zod"
import { previewItems, readData } from "./data"
import { previewCss } from "./generate/css"
import type { Mode } from "./registry"
import { type BuilderState, overrides } from "./state"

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
  /** The application's fields and the rows to show; `null` for the example's. */
  data: z
    .object({ fields: z.unknown(), items: z.array(z.record(z.string(), z.unknown())) })
    .transform(({ fields, items }, context) => {
      const read = readData({ fields, sample: items })
      if (read) return { fields: read.fields, items: read.sample }
      context.addIssue({ code: "custom", message: "no field" })
      return z.NEVER
    })
    .nullable(),
  start: z.string(),
})
export type Config = z.infer<typeof config>

const preview = { source: z.literal("dv-preview"), version: z.literal(PROTOCOL) }
const ready = z.strictObject(preview)
const viewed = z.object({ ...preview, query: z.string().max(4000) })

export const configMessage = (state: BuilderState, mode: Mode, view: View): Config => ({
  source: "dv-builder",
  version: PROTOCOL,
  mode,
  view,
  css: previewCss(state, mode),
  locale: state.locale,
  messages: { ...overrides(state) },
  data: state.data && { fields: state.data.fields, items: previewItems(state.data) },
  start: state.start,
})

export const viewMessage = (query: string): z.infer<typeof viewed> => ({
  source: "dv-preview",
  version: PROTOCOL,
  query,
})

export const readView = (data: unknown): string | undefined => viewed.safeParse(data).data?.query

export const readyMessage = (): z.infer<typeof ready> => ({
  source: "dv-preview",
  version: PROTOCOL,
})

export const readConfig = (data: unknown): Config | undefined => config.safeParse(data).data

export const readReady = (data: unknown): boolean => ready.safeParse(data).success
