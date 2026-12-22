"use client"

import { type ReactNode, useState } from "react"
import { Button } from "@/components/ui/button"

export interface CodeBlockProps {
  /** The raw text, which is what gets copied. */
  code: string
  /** The same text, colored. Without it, the text shows as it is. */
  children?: ReactNode
  /** The name of the copy button, where "Copier" alone would not say what. */
  label?: string
}

const SAID = { idle: "Copier", copied: "Copié", failed: "Copie impossible" }

export function CodeBlock({ code, children, label }: CodeBlockProps) {
  return (
    <div className="code">
      {children ?? (
        // A block that scrolls sideways is reached from the keyboard.
        // biome-ignore lint/a11y/noNoninteractiveTabindex: see above
        <pre tabIndex={0}>
          <code>{code}</code>
        </pre>
      )}
      <CopyButton text={code} label={label} />
    </div>
  )
}

export function CopyButton({ text, label }: { text: string; label?: string | undefined }) {
  const [state, setState] = useState<keyof typeof SAID>("idle")
  return (
    <Button
      variant="outline"
      size="sm"
      {...(label && state === "idle" ? { "aria-label": label } : {})}
      onClick={async () => {
        const result = await navigator.clipboard.writeText(text).then(
          () => "copied" as const,
          () => "failed" as const,
        )
        setState(result)
        setTimeout(() => setState("idle"), 2000)
      }}
    >
      <span aria-live="polite">{SAID[state]}</span>
    </Button>
  )
}
