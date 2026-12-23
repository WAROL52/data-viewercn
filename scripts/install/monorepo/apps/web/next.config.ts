import type { NextConfig } from "next"

const config: NextConfig = {
  // The workspace's packages are sources.
  transpilePackages: ["@acme/ui", "@acme/data-views"],
  rewrites: async () => [{ source: "/api/:path*", destination: `${process.env.API_URL}/:path*` }],
}

export default config
