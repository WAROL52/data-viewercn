/**
 * The chart of a view, built where the data is: the columns it draws are read for every matching
 * item and given to the model the browser uses, so the two can't differ.
 */
import { z } from "zod"
import {
  AGG_OPS,
  CHART_FLAGS,
  CHART_PERIODS,
  CHART_STATS,
  CHART_TYPES,
  CHART_VARIANTS,
  type ChartConfig,
  ZOOMS,
} from "../model/state.ts"

const name = z.string().max(200)

/** A chart's configuration, as a browser sends it. */
export const chartSchema: z.ZodType<ChartConfig> = z.object({
  type: z.enum(CHART_TYPES),
  x: name,
  group: name.optional(),
  third: name.optional(),
  variant: z.enum(CHART_VARIANTS).optional(),
  bucket: z.enum(ZOOMS).optional(),
  done: name.optional(),
  period: z.enum(CHART_PERIODS).optional(),
  target: z.number().positive().optional(),
  y: z.object({ op: z.enum(AGG_OPS), field: name.optional() }),
  flags: z.array(z.enum(CHART_FLAGS)),
  stats: z.array(z.enum(CHART_STATS)),
  sort: z.enum(["none", "asc", "desc"]),
  maxSlices: z.number().int().positive().optional(),
})

/** A language tag the runtime can write dates in. */
export const localeSchema = z.string().refine((tag) => {
  try {
    return Intl.getCanonicalLocales(tag).length === 1
  } catch {
    return false
  }
}, "not a locale")

/** The fields a chart reads, those it names whether they are exposed or not. */
export const chartFields = ({ x, group, third, y, done }: ChartConfig): string[] =>
  [x, group, third, y.field, done].filter((key): key is string => Boolean(key))
