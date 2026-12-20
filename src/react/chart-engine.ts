/** What draws the charts: the parts of ECharts they use, loaded on its own (ADR 0010). */
import {
  BarChart,
  ChordChart,
  FunnelChart,
  GaugeChart,
  HeatmapChart,
  LineChart,
  PieChart,
  RadarChart,
  SankeyChart,
  ScatterChart,
  SunburstChart,
  TreeChart,
  TreemapChart,
} from "echarts/charts"
import {
  CalendarComponent,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  PolarComponent,
  RadarComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
} from "echarts/components"
import { init, use } from "echarts/core"
import { LabelLayout, UniversalTransition } from "echarts/features"
import { SVGRenderer } from "echarts/renderers"

use([
  BarChart,
  LineChart,
  PieChart,
  HeatmapChart,
  TreemapChart,
  SunburstChart,
  SankeyChart,
  RadarChart,
  GaugeChart,
  CalendarComponent,
  RadarComponent,
  ScatterChart,
  ChordChart,
  FunnelChart,
  TreeChart,
  PolarComponent,
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  MarkLineComponent,
  TitleComponent,
  TooltipComponent,
  VisualMapComponent,
  LabelLayout,
  UniversalTransition,
  SVGRenderer,
])

export { init }

/** The drawing as markup, for the server and the first paint. */
export function still(option: object, width: number, height: number): string {
  const drawing = init(null, null, { renderer: "svg", ssr: true, width, height })
  drawing.setOption({ ...option, animation: false })
  const svg = drawing.renderToSVGString()
  drawing.dispose()
  return svg
}
