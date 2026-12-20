/** Gives the reader a file made in the page. */
export function download(url: string, name: string): void {
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
}

export function downloadText(text: string, type: string, name: string): void {
  download(`data:${type};charset=utf-8,${encodeURIComponent(text)}`, name)
}
