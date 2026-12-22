"use client"

import { guide, guideMarkdown, type Step } from "../builder/generate/guide"
import type { BuilderState } from "../builder/state"
import { CopyButton } from "./code-block"
import { LiveCode } from "./live-code"

function GuideStep({ step }: { step: Step }) {
  return (
    <li>
      <h3>{step.title}</h3>
      {step.text.map((text) => (
        <p key={text} className="builder-note">
          {text}
        </p>
      ))}
      {step.blocks.map((block) => (
        <figure key={`${block.file} ${block.label}`}>
          {block.file ? <figcaption>{block.file}</figcaption> : null}
          <LiveCode code={block.code} lang={block.lang} label={block.label} />
        </figure>
      ))}
      {/* With one block, its own button copies it all. */}
      {step.blocks.length > 1 ? (
        <CopyButton text={guideMarkdown([step])} label={`Tout copier : ${step.title}`}>
          Tout copier
        </CopyButton>
      ) : null}
    </li>
  )
}

export function GuideView({ state }: { state: BuilderState }) {
  const steps = guide(state)
  return (
    <>
      <CopyButton text={guideMarkdown(steps)} label="Copier tout le guide">
        Copier tout le guide
      </CopyButton>
      <ol className="builder-guide">
        {steps.map((step) => (
          <GuideStep key={step.id} step={step} />
        ))}
      </ol>
    </>
  )
}
