import { describe, expect, it } from "vitest"
import { decodeShare, encodeShare, linkOf, readFile, sharedFrom } from "./share"
import { INITIAL, serialize, setData, setLocale, setValue } from "./state"

const state = setData(setLocale(setValue(INITIAL, "primary", "light", "#123456"), "fr"), {
  fields: { name: { type: "text" } },
  sample: [{ id: 1, name: "Ada Lovelace" }],
})

/** Anything, packed as a link packs it. */
async function packed(text: string): Promise<string> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream("deflate-raw"))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  return btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "")
}

describe("a share link", () => {
  it("brings the configuration back, without the sample's rows", async () => {
    const link = await encodeShare(state)
    expect(link).toMatch(/^[\w-]+$/)
    const read = await decodeShare(link)
    expect(read).toEqual({ ...state, data: { fields: state.data?.fields, sample: [] } })
    expect(sharedFrom(await linkOf("https://x.test/builder/?a=1#old", state))).toBe(link)
  })

  it("is nothing when it can't be read, or is another version, or too large", async () => {
    for (const bad of [
      "",
      "!!!",
      "abc",
      await packed("not json"),
      await packed('{"version":99}'),
      await packed("null"),
      await packed(`{"version":1,"x":"${"a".repeat(600_000)}"}`),
      "a".repeat(100_000),
    ])
      expect(await decodeShare(bad)).toBeUndefined()
    expect(sharedFrom("https://x.test/builder/#top")).toBeUndefined()
  })
})

describe("a file", () => {
  it("is the whole state, rows included", () => {
    expect(readFile(serialize(state))).toEqual(state)
    for (const bad of ["", "[]", '{"version":99}']) expect(readFile(bad)).toBeUndefined()
  })
})
