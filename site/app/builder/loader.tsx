"use client"

import dynamic from "next/dynamic"

/** What the page holds until the builder's code has run: the same shape, so little moves. */
const Loading = () => (
  <div className="builder">
    <section aria-label="Réglages" className="builder-settings">
      <p role="status" className="builder-note">
        Chargement du builder… Vous y réglez le thème, la langue, vos données et votre projet sur
        les vraies vues, puis vous copiez seulement ce qui diffère de ce que vous avez déjà.
      </p>
    </section>
    <div className="builder-preview">
      <div className="builder-frame" />
    </div>
  </div>
)

/** The builder reads the browser's storage and loads the views: nothing of it is built ahead. */
const Builder = dynamic(async () => (await import("../../ui/builder.tsx")).Builder, {
  ssr: false,
  loading: Loading,
})

export function BuilderLoader() {
  return <Builder previewSrc={`${process.env.NEXT_PUBLIC_BASE_PATH}/builder/preview/`} />
}
