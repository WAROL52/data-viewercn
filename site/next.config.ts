import path from "node:path"
import type { NextConfig } from "next"

// GitHub Pages serves files only, under the name of the repository.
const config: NextConfig = {
  output: "export",
  basePath: process.env.PAGES_BASE_PATH ?? "",
  trailingSlash: true,
  turbopack: { root: path.join(import.meta.dirname, "..") },
  experimental: { externalDir: true },
}
export default config
