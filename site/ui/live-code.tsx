"use client"

import { useEffect, useState } from "react"
import type { highlight, Language } from "../lib/highlight"
import { CodeBlock } from "./code-block"

/** The highlighter is fetched the first time a block needs it. */
const loadHighlight = async (): Promise<typeof highlight> =>
  (await import("../lib/highlight")).highlight

export interface LiveCodeProps {
  code: string
  lang: Language
  label?: string
  load?: typeof loadHighlight
}

/** A block whose text changes: plain at once, colored as soon as it can be, in the same box. */
export function LiveCode({ code, lang, label, load = loadHighlight }: LiveCodeProps) {
  const [colored, setColored] = useState<{ code: string; html: string }>()
  useEffect(() => {
    let wanted = true
    load()
      .then((color) => color(code, lang))
      .then((html) => wanted && setColored({ code, html }))
      // Without the highlighter the text is still there, and copied all the same.
      .catch(() => {})
    return () => {
      wanted = false
    }
  }, [code, lang, load])
  return (
    <CodeBlock code={code} {...(label ? { label } : {})}>
      {colored?.code === code ? (
        // Shiki escapes the text it colors.
        // biome-ignore lint/security/noDangerouslySetInnerHtml: see above
        <div className="code-colored" dangerouslySetInnerHTML={{ __html: colored.html }} />
      ) : null}
    </CodeBlock>
  )
}
