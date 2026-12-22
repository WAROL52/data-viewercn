"use client"

import dynamic from "next/dynamic"

/** The builder reads the browser's storage and loads the views: nothing of it is built ahead. */
const Builder = dynamic(async () => (await import("../../ui/builder.tsx")).Builder, {
  ssr: false,
  loading: () => <p className="builder-loading">Chargement du builder…</p>,
})

export function BuilderLoader() {
  return <Builder previewSrc={`${process.env.NEXT_PUBLIC_BASE_PATH}/builder/preview/`} />
}
