/** What draws the charts: the parts of ECharts they use, loaded on its own (ADR 0010). */
import {
  BarChart,
  GaugeChart,
  HeatmapChart,
  LineChart,
  PictorialBarChart,
  PieChart,
  RadarChart,
  SankeyChart,
  ScatterChart,
  SunburstChart,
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
  PictorialBarChart,
  ScatterChart,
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
