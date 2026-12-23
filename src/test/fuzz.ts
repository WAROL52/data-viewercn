/**
 * Inputs drawn at random from a fixed seed, so a failure is one to replay:
 * `FUZZ_SEED=<seed> pnpm run test`. `FUZZ_RUNS` asks for more of them.
 */
export const SEED = Number(process.env.FUZZ_SEED ?? 20261223)
export const RUNS = Number(process.env.FUZZ_RUNS ?? 150)

export interface Draw {
  /** A whole number from 0 to `below` excluded. */
  int(below: number): number
  chance(odds: number): boolean
  pick<T>(list: readonly T[]): T
  some<T>(most: number, one: () => T): T[]
}

/** mulberry32: small, and the same everywhere. */
export function draw(seed: number): Draw {
  let state = seed >>> 0
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const int = (below: number): number => Math.floor(next() * below)
  return {
    int,
    chance: (odds) => next() < odds,
    pick: <T>(list: readonly T[]): T => list[int(list.length)] as T,
    some: <T>(most: number, one: () => T): T[] => Array.from({ length: int(most + 1) }, one),
  }
}

/** Every case of a property, each drawn from its own seed; a failure says which. */
export async function forAll<T>(
  make: (random: Draw) => T,
  holds: (value: T) => unknown,
  runs = RUNS,
): Promise<void> {
  for (let run = 0; run < runs; run++) {
    const value = make(draw(SEED + run))
    try {
      await holds(value)
    } catch (error) {
      throw new Error(
        `FUZZ_SEED=${SEED + run} FUZZ_RUNS=1 fails on ${JSON.stringify(value)}: ${error instanceof Error ? error.message : error}`,
        { cause: error },
      )
    }
  }
}

/** Names that an object answers to without having been given them. */
export const TRAPS = [
  "__proto__",
  "constructor",
  "prototype",
  "toString",
  "hasOwnProperty",
  "valueOf",
  "secret",
  "",
]

const ODD = [
  "",
  " ",
  '"',
  "'",
  ":",
  ",",
  "..",
  "*",
  "**",
  "-",
  "%",
  "_",
  "\\",
  "\u0000",
  "\ud800",
  "😀",
  "é",
  "ς",
  "İ",
  "@today",
  "@me",
  "@today-999999999d",
  "1e999",
  "-0",
  "NaN",
  "Infinity",
  "0000-01-01",
  "9999-12-31",
  "2026-13-45",
  "has:",
  "no:",
  "OR",
  "AND",
  ">",
  ">=",
  "<",
]

/** A text made of words of the data and of what breaks parsers. */
export const text = (random: Draw, words: readonly string[], most = 4): string =>
  random
    .some(most, () => {
      const word = random.pick(random.chance(0.6) ? words : ODD)
      return word.slice(random.chance(0.3) ? random.int(word.length + 1) : 0)
    })
    .join(random.pick(["", " ", "*"]))

/** A filter as someone could type it, mostly well formed. */
export function filter(random: Draw, names: readonly string[], values: readonly string[]): string {
  const condition = (): string => {
    const not = random.chance(0.25) ? "-" : ""
    const value = () => {
      const chosen = random.chance(0.75) ? random.pick(values) : text(random, values, 2)
      // As `quoteValue` writes it.
      return /^'|[\s,"]/.test(chosen) ? `"${chosen}"` : chosen
    }
    const name = random.chance(0.9) ? random.pick(names) : random.pick(TRAPS)
    switch (random.int(8)) {
      case 0:
        return `${not}${value()}`
      case 1:
        return `${not}${random.pick(["has", "no"])}:${name}`
      case 2:
        return `${not}${name}:${random.pick([">", ">=", "<", "<="])}${value()}`
      case 3:
        return `${not}${name}:${value()}..${value()}`
      case 4:
        return `${not}${name}:${value()},${value()}`
      case 5:
        return `${not}${name}:*${value()}*`
      default:
        return `${not}${name}:${value()}`
    }
  }
  return [condition(), ...random.some(3, () => (random.chance(0.2) ? "OR " : "") + condition())]
    .join(" ")
    .slice(0, 2000)
}

/** Anything JSON can carry, a few levels deep. */
export function anything(random: Draw, words: readonly string[], depth = 3): unknown {
  switch (random.int(depth ? 9 : 6)) {
    case 0:
      return null
    case 1:
      return random.chance(0.5)
    case 2:
      return random.pick([0, -1, 1, 1.5, 200, 1e12, 1e300, -1e300])
    case 3:
      return random.pick(TRAPS)
    case 4:
      return text(random, words)
    case 5:
      return "x".repeat(random.pick([200, 500, 2001, 100_000]))
    case 6:
    case 7:
      return random.some(3, () => anything(random, words, depth - 1))
    default:
      // Parsed, so that `__proto__` is a key like any other.
      return JSON.parse(
        `{${random
          .some(3, () => {
            const key = random.pick([...TRAPS, ...words.slice(0, 5)])
            return `${JSON.stringify(key)}:${JSON.stringify(anything(random, words, depth - 1) ?? null)}`
          })
          .join(",")}}`,
      )
  }
}
