/** What `test:latest` changes in its copy of the repository, and what it says at the end. */

/** The dependencies whose new versions can break data-viewercn or a project that holds it. */
const WATCHED =
  /^(@ui-sdk\/.+|zod|prisma|@prisma\/.+|echarts|next|react|react-dom|@types\/react|@types\/react-dom|tailwindcss|@tailwindcss\/postcss|@base-ui\/react|@tanstack\/react-query.*|shadcn|@orpc\/.+)$/

export const watched = (name) => WATCHED.test(name)

/** An alias such as `"hono5": "npm:hono@5.0.3"` follows its package; Hono 4 stays pinned. */
const ALIASES = { hono5: "npm:hono@latest" }

/** `pins` are the versions some packages take in place of the one their `latest` tag names. */
export function latestManifest(manifest, pins = {}) {
  const next = structuredClone(manifest)
  for (const block of ["dependencies", "devDependencies"])
    for (const name of Object.keys(next[block] ?? {})) {
      if (ALIASES[name]) next[block][name] = ALIASES[name]
      else if (watched(name)) next[block][name] = pins[name] ?? "latest"
    }
  return next
}

/** `name@version` or `name`, as a registry item writes its dependencies. */
export function latestRef(ref) {
  const at = ref.indexOf("@", 1)
  const name = at === -1 ? ref : ref.slice(0, at)
  return watched(name) ? `${name}@latest` : ref
}

export function summary(steps, versions, notes = []) {
  return [
    "## data-viewercn on the latest versions",
    "",
    "| Step | Result |",
    "| --- | --- |",
    ...steps.map(([step, passed]) => `| ${step} | ${passed ? "passed" : "**failed**"} |`),
    "",
    "| Package | Version |",
    "| --- | --- |",
    ...[...versions].sort().map(([name, found]) => `| ${name} | ${found.join(", ")} |`),
    "",
    ...notes,
  ].join("\n")
}
