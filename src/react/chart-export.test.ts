import { afterEach, expect, test, vi } from "vitest"
import { exportChart, svgFile } from "./chart-export.ts"

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  document.body.replaceChildren()
})

function drawing(background = ""): SVGSVGElement {
  const host = document.createElement("div")
  host.style.backgroundColor = background
  host.innerHTML =
    '<svg><path fill="var(--chart-1)" stroke="#000"></path><text stroke="light-dark(#000, #fff)">a</text></svg>'
  document.body.append(host)
  return host.firstChild as SVGSVGElement
}

test("a file paints its background and writes out the colours of the theme", () => {
  const svg = drawing("rgb(1, 2, 3)")
  const styles = window.getComputedStyle.bind(window)
  vi.spyOn(window, "getComputedStyle").mockImplementation((element) =>
    element.tagName === "path" || element.tagName === "text"
      ? ({ getPropertyValue: () => "rgb(9, 9, 9)" } as unknown as CSSStyleDeclaration)
      : styles(element),
  )
  const file = svgFile(svg)
  expect(file).toContain('fill="rgb(9, 9, 9)"')
  expect(file).toContain('stroke="rgb(9, 9, 9)"')
  expect(file).toContain('stroke="#000"')
  expect(file).toContain('fill="rgb(1, 2, 3)"')
  expect(svg.querySelector("rect")).toBeNull()
})

test("without a painted background, the file is white", () => {
  expect(svgFile(drawing())).toContain('fill="#ffffff"')
})

test("the drawing is downloaded as SVG, or painted into a PNG", () => {
  const links: string[] = []
  vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    links.push(`${this.download} ${this.href.slice(0, 18)}`)
  })
  exportChart(drawing(), "svg")
  expect(links).toEqual(["chart.svg data:image/svg+xml"])

  const drawImage = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({ drawImage } as never)
  vi.spyOn(HTMLCanvasElement.prototype, "toDataURL").mockReturnValue("data:image/png;base64,AA")
  vi.stubGlobal(
    "Image",
    class {
      width = 100
      height = 50
      onload = () => {}
      set src(_: string) {
        this.onload()
      }
    },
  )
  exportChart(drawing(), "png")
  expect(drawImage).toHaveBeenCalledWith(expect.anything(), 0, 0, 200, 100)
  expect(links[1]).toBe("chart.png data:image/png;bas")
})
