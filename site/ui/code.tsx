import { highlight, type Language } from "../lib/highlight"
import { CodeBlock } from "./code-block"

/** A block of the documentation, colored while the site is built: no highlighter is sent. */
export async function Code({ children, lang = "tsx" }: { children: string; lang?: Language }) {
  const html = await highlight(children, lang)
  return (
    <CodeBlock code={children}>
      {/* Shiki escapes the text it colors, and the text is the site's own. */}
      {/* biome-ignore lint/security/noDangerouslySetInnerHtml: see above */}
      <div className="code-colored" dangerouslySetInnerHTML={{ __html: html }} />
    </CodeBlock>
  )
}
