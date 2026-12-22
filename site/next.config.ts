import path from "node:path"
import type { NextConfig } from "next"

// GitHub Pages serves files only, under the name of the repository.
const config: NextConfig = {
  output: "export",
  basePath: process.env.PAGES_BASE_PATH ?? "",
  trailingSlash: true,
  // For the address of the frame, which Next doesn't prefix as it does a link's.
  env: { NEXT_PUBLIC_BASE_PATH: process.env.PAGES_BASE_PATH ?? "" },
  turbopack: { root: path.join(import.meta.dirname, "..") },
  experimental: { externalDir: true },
}
export default config
