/** Driving a real browser with agent-browser (npm i -g agent-browser), for the browser tests. */
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"

export function browserSession(session) {
  function browser(...args) {
    return ask(args)
  }
  function ask(args, input) {
    const run = spawnSync("agent-browser", ["--session", session, "--json", ...args], {
      encoding: "utf8",
      timeout: 60_000,
      maxBuffer: 32 * 1024 * 1024,
      ...(input === undefined ? {} : { input }),
    })
    if (run.error) throw run.error
    const reply = JSON.parse(run.stdout)
    if (!reply.success) throw new Error(`agent-browser ${args.join(" ")}: ${reply.error}`)
    return reply.data
  }
  const js = (code) => browser("eval", code).result
  /** A script too long to be an argument, such as a library. */
  const script = (code) => ask(["eval", "--stdin"], code).result

  /** Waits for the page to reach a value, then returns what it last saw. */
  async function until(read, done) {
    let value = read()
    for (let i = 0; i < 40 && !done(value); i++) {
      await new Promise((r) => setTimeout(r, 100))
      value = read()
    }
    return value
  }
  const becomes = async (read, expected) => {
    const wanted = JSON.stringify(expected)
    assert.deepEqual(await until(read, (v) => JSON.stringify(v) === wanted), expected)
  }

  /** Runs each check, the page throwing nothing during it; says how many failed. */
  async function run(checks) {
    let failed = 0
    for (const [name, check] of Object.entries(checks)) {
      try {
        browser("errors", "--clear")
        await check()
        assert.deepEqual(browser("errors").errors, [], "the page threw")
        console.log(`  ok    ${name}`)
      } catch (e) {
        failed++
        console.log(
          `  FAIL  ${name}\n        ${e.message.split("\n").slice(0, 40).join("\n        ")}`,
        )
      }
    }
    return failed
  }

  return { browser, js, script, until, becomes, run }
}
