/** The drawing as a file, SVG or PNG. */

const THEMED = /var\(|light-dark\(/

/** The colour behind an element, which a file has to paint itself. */
function backgroundOf(element: Element): string {
  for (let e: Element | null = element; e; e = e.parentElement) {
    const color = getComputedStyle(e).backgroundColor
    if (color && color !== "transparent" && color !== "rgba(0, 0, 0, 0)") return color
  }
  return "#ffffff"
}

/** The drawing on its own: a file has no theme, so its colours are written out. */
export function svgFile(svg: SVGSVGElement): string {
  const copy = svg.cloneNode(true) as SVGSVGElement
  const copies = copy.querySelectorAll("*")
  svg.querySelectorAll("*").forEach((element, i) => {
    for (const name of ["fill", "stroke", "stop-color"]) {
      if (THEMED.test(element.getAttribute(name) ?? ""))
        copies[i]?.setAttribute(name, getComputedStyle(element).getPropertyValue(name))
    }
  })
  const behind = document.createElementNS("http://www.w3.org/2000/svg", "rect")
  behind.setAttribute("width", "100%")
  behind.setAttribute("height", "100%")
  behind.setAttribute("fill", backgroundOf(svg))
  copy.prepend(behind)
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg")
  return new XMLSerializer().serializeToString(copy)
}

function download(url: string, name: string): void {
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
}

export function exportChart(svg: SVGSVGElement, format: "svg" | "png"): void {
  const url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgFile(svg))}`
  if (format === "svg") {
    download(url, "chart.svg")
    return
  }
  const image = new Image()
  image.onload = () => {
    // Twice the size, for screens with dense pixels.
    const canvas = document.createElement("canvas")
    canvas.width = image.width * 2
    canvas.height = image.height * 2
    const context = canvas.getContext("2d") as CanvasRenderingContext2D
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    download(canvas.toDataURL("image/png"), "chart.png")
  }
  image.src = url
}
