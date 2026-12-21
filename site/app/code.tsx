"use client"
import { useState } from "react"
import { Button } from "@/components/ui/button"

export function Code({ children }: { children: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="code">
      {/* A block that scrolls sideways is reached from the keyboard. */}
      {/* biome-ignore lint/a11y/noNoninteractiveTabindex: see above */}
      <pre tabIndex={0}>
        <code>{children}</code>
      </pre>
      <Button
        variant="outline"
        size="sm"
        onClick={async () => {
          await navigator.clipboard.writeText(children)
          setCopied(true)
          setTimeout(() => setCopied(false), 2000)
        }}
      >
        <span aria-live="polite">{copied ? "Copié" : "Copier"}</span>
      </Button>
    </div>
  )
}
