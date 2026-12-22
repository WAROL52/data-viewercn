/**
 * A configuration handed to someone else: in the address, after the `#`, which no server sees, or in
 * a file. Versioned with the state, and read as anything a stranger may have written.
 */
import { type BuilderState, restore, STATE_VERSION, serialize } from "./state"

const KEY = "#s="
const LONGEST = 60_000
const LARGEST = 500_000

/** The bytes through a (de)compression, or nothing past the limit. */
async function through(
  bytes: Uint8Array<ArrayBuffer>,
  transform: CompressionStream | DecompressionStream,
): Promise<Uint8Array | undefined> {
  const writer = transform.writable.getWriter()
  // What fails is told by the reading side.
  writer
    .write(bytes)
    .then(() => writer.close())
    .catch(() => {})
  const reader = transform.readable.getReader()
  const chunks: Uint8Array[] = []
  let size = 0
  for (let part = await reader.read(); !part.done; part = await reader.read()) {
    size += part.value.length
    if (size > LARGEST) {
      await reader.cancel()
      return undefined
    }
    chunks.push(part.value)
  }
  const all = new Uint8Array(size)
  let at = 0
  for (const chunk of chunks) {
    all.set(chunk, at)
    at += chunk.length
  }
  return all
}

export async function encodeShare(state: BuilderState): Promise<string> {
  // The rows are the application's: a link carries its fields only.
  const shared = { ...state, data: state.data && { ...state.data, sample: [] } }
  const bytes = new TextEncoder().encode(serialize(shared))
  const packed = (await through(bytes, new CompressionStream("deflate-raw"))) as Uint8Array
  return btoa(Array.from(packed, (byte) => String.fromCharCode(byte)).join(""))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "")
}

/** A state written by this version, or nothing. */
export function readFile(text: string): BuilderState | undefined {
  try {
    const version = (JSON.parse(text) as { version?: unknown } | null)?.version
    return version === STATE_VERSION ? restore(text) : undefined
  } catch {
    return undefined
  }
}

export async function decodeShare(link: string): Promise<BuilderState | undefined> {
  if (link === "" || link.length > LONGEST) return undefined
  try {
    const binary = atob(link.replaceAll("-", "+").replaceAll("_", "/"))
    const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0))
    const unpacked = await through(bytes, new DecompressionStream("deflate-raw"))
    return unpacked && readFile(new TextDecoder().decode(unpacked))
  } catch {
    return undefined
  }
}

export const linkOf = async (address: string, state: BuilderState): Promise<string> =>
  `${address.replace(/[?#].*$/, "")}${KEY}${await encodeShare(state)}`

/** The configuration an address carries, still packed. */
export const sharedFrom = (address: string): string | undefined => {
  const at = address.indexOf(KEY)
  return at < 0 ? undefined : address.slice(at + KEY.length)
}
