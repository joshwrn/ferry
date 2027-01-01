/** What each step of the `pr` skill cost in tokens, time and dollars, as an HTML table for the PR
 * body.
 *
 * The skill starts the first command of each step with `echo "pr-stage: N name"`. Claude Code writes
 * that call, and each model response with its `usage`, to the session's transcript. A response
 * belongs to the last marker before it. Each subagent gets a row of its own under the step that
 * spawned it.
 *
 * `node scripts/pr-tokens.mjs [SESSION.jsonl]` — without a path, the newest session of this
 * directory that has a marker.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import { homedir } from "node:os"
import { join } from "node:path"
import process from "node:process"

const MARKER = /^echo "pr-stage: ([^"]+)"/

/** Dollars per million tokens, from the published API prices. Every Haiku price is 5x once the prompt
 * passes 100K tokens. On a subscription Claude Code is not billed by the token, so there the cost is
 * what the same work would cost on the API. */
const PRICES = {
  "claude-opus-5-6": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-opus-5-5": { input: 4, output: 20, cacheRead: 0.2 },
  "claude-sonnet-5-6": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-sonnet-5-5": { input: 2, output: 10, cacheRead: 0.1 },
  "claude-haiku-5-5": {
    input: 0.1,
    output: 0.5,
    cacheRead: 0.01,
    longPromptFactor: 5,
  },
}
const LONG_PROMPT = 100_000

/** A cache write costs 1.25x input for the 5-minute cache and 2x for the 1-hour one. A model with no
 * price is `NaN`, so the table shows the cost is unknown rather than free. Claude Code writes some
 * `<synthetic>` responses of its own, which use no tokens and so cost nothing. A model id can carry
 * a context suffix, such as `claude-opus-5-5[1m]`, that does not change its price. */
const costOf = ({ model, usage }) => {
  const cacheWrite = usage.cache_creation_input_tokens ?? 0
  const cacheRead = usage.cache_read_input_tokens ?? 0
  const prompt = usage.input_tokens + cacheWrite + cacheRead
  const didUseTokens = prompt + usage.output_tokens > 0
  if (!didUseTokens) return 0
  const price = PRICES[model.replace(/\[.*\]$/, "")]
  if (!price) return Number.NaN
  const cacheWrite1h = usage.cache_creation?.ephemeral_1h_input_tokens ?? 0
  const cacheWrite5m = cacheWrite - cacheWrite1h
  const factor = prompt > LONG_PROMPT ? (price.longPromptFactor ?? 1) : 1
  const inputCost =
    price.input * (usage.input_tokens + 1.25 * cacheWrite5m + 2 * cacheWrite1h)
  const cacheReadCost = price.cacheRead * cacheRead
  const outputCost = price.output * usage.output_tokens
  return (factor * (inputCost + cacheReadCost + outputCost)) / 1_000_000
}

const secondsBetween = (start, end) =>
  (Date.parse(end) - Date.parse(start)) / 1000

/** The last line can be half written while the session runs. The transcript also keeps an undated
 * `api-request-blob` copy of each request, which repeats earlier responses, so only `assistant`
 * entries are read. */
const readResponses = (file) =>
  readFileSync(file, "utf8")
    .split("\n")
    .flatMap((line) => {
      try {
        const entry = JSON.parse(line)
        return entry.type === "assistant" ? [entry] : []
      } catch {
        return []
      }
    })

const toolUses = (entry) =>
  Array.isArray(entry.message?.content)
    ? entry.message.content.filter((block) => block.type === "tool_use")
    : []

/** A session can run the skill more than once, and each run starts again at step 1. Only the last
 * run's markers count. */
export const findMarkers = (entries) => {
  const markers = entries.flatMap((entry) =>
    toolUses(entry).flatMap((block) => {
      const match = MARKER.exec(block.input?.command?.trim() ?? "")
      return match ? [{ name: match[1], at: entry.timestamp }] : []
    }),
  )
  const latestStart = markers.findLastIndex((marker) =>
    marker.name.startsWith("1 "),
  )
  return markers.slice(Math.max(latestStart, 0))
}

/** A response is written once per content block, each carrying the whole response's usage, so only
 * its last entry is kept. A response that writes a marker usually opens with a thinking block dated
 * before the marker. Keeping that first entry would hand the response to the step before. */
const lastOfEachResponse = (entries) => {
  const byId = new Map()
  for (const entry of entries) {
    if (entry.message?.usage) byId.set(entry.message.id, entry)
  }
  return [...byId.values()]
}

const familyOf = (model) => model.match(/^claude-([a-z]+)/)?.[1] ?? model

/** A step can change model or effort partway through, so `model` and `effort` list every distinct
 * value that wrote its responses. */
const tally = (entries) => {
  const tokens = { input: 0, cacheWrite: 0, cacheRead: 0, output: 0, cost: 0 }
  for (const { message } of entries) {
    tokens.input += message.usage.input_tokens
    tokens.cacheWrite += message.usage.cache_creation_input_tokens ?? 0
    tokens.cacheRead += message.usage.cache_read_input_tokens ?? 0
    tokens.output += message.usage.output_tokens
    tokens.cost += costOf(message)
  }
  const distinct = (values) => [...new Set(values.filter(Boolean))].join(", ")
  return {
    model: distinct(entries.map((entry) => familyOf(entry.message.model))),
    effort: distinct(entries.map((entry) => entry.effort)),
    ...tokens,
  }
}

/** A subagent runs in the background and can still be working after the next marker, so it belongs
 * to the step that spawned it, not to every step it spans. The last step has no next marker, so it
 * ends at the session's last response. */
export const tallySteps = (markers, sessionEntries, subagents) => {
  const stepIndexAt = (timestamp) =>
    markers.findLastIndex((marker) => marker.at <= timestamp)
  const responses = lastOfEachResponse(sessionEntries)
  const end = sessionEntries.at(-1)?.timestamp
  return markers.map((marker, index) => ({
    name: marker.name,
    seconds: secondsBetween(marker.at, markers[index + 1]?.at ?? end),
    ...tally(
      responses.filter((entry) => stepIndexAt(entry.timestamp) === index),
    ),
    subagents: subagents
      .filter((subagent) => stepIndexAt(subagent.spawnedAt) === index)
      .map((subagent) => ({
        name: subagent.name,
        seconds: secondsBetween(
          subagent.spawnedAt,
          subagent.entries.at(-1).timestamp,
        ),
        ...tally(lastOfEachResponse(subagent.entries)),
      })),
  }))
}

const formatCount = (count) => count.toLocaleString("en-US")

const formatCost = (cost) => (Number.isNaN(cost) ? "?" : `$${cost.toFixed(2)}`)

const formatSeconds = (seconds) => {
  const whole = Math.round(seconds)
  const minutes = Math.floor(whole / 60)
  const rest = whole % 60
  return minutes > 0 ? `${minutes}m ${rest}s` : `${rest}s`
}

const COLUMNS = [
  "Step",
  "Model",
  "Effort",
  "Time",
  "Input",
  "Cache write",
  "Cache read",
  "Output",
  "Cost",
]

/** GitHub reads no Markdown inside an HTML table, so a code span has to be written as a tag. */
const toHtml = (text) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replace(/`([^`]+)`/g, "<code>$1</code>")

const row = ({
  name,
  model,
  effort,
  seconds,
  input,
  cacheWrite,
  cacheRead,
  output,
  cost,
}) => {
  const labels = [name, model, effort].map((text) => `<td>${toHtml(text)}</td>`)
  const numbers = [
    formatSeconds(seconds),
    ...[input, cacheWrite, cacheRead, output].map(formatCount),
    formatCost(cost),
  ].map((text) => `<td align="right" nowrap>${text}</td>`)
  return `<tr>${[...labels, ...numbers].join("")}</tr>`
}

/** GitHub's stylesheet shrinks a table to its content and drops `style`. A first column wider than
 * any page makes the table fill the width, and the browser narrows that column to fit. */
const headerRow = () => {
  const [first, ...rest] = COLUMNS
  return `<tr><th align="left" width="2000">${first}</th>${rest.map((name) => `<th nowrap>${name}</th>`).join("")}</tr>`
}

/** A blank line would end the HTML block, and GitHub would read the rest as Markdown. */
export const toTable = (steps) => {
  const all = steps.flatMap((step) => [step, ...step.subagents])
  const total = (key) => all.reduce((sum, each) => sum + each[key], 0)
  return [
    "<table>",
    headerRow(),
    ...steps.flatMap((step) => [
      row(step),
      ...step.subagents.map((subagent) =>
        row({ ...subagent, name: `↳ ${subagent.name}` }),
      ),
    ]),
    // A subagent runs alongside its step, so only the steps add up to the run's time.
    row({
      name: "All",
      model: "",
      effort: "",
      seconds: steps.reduce((sum, step) => sum + step.seconds, 0),
      input: total("input"),
      cacheWrite: total("cacheWrite"),
      cacheRead: total("cacheRead"),
      output: total("output"),
      cost: total("cost"),
    }),
    "</table>",
  ].join("\n")
}

/** A session that has not run the skill yet is passed over, so a second session open in the same
 * worktree does not take its place. */
const newestMarkedSession = () => {
  const configDir = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), ".claude")
  const dir = join(
    configDir,
    "projects",
    process.cwd().replace(/[^a-zA-Z0-9]/g, "-"),
  )
  if (!existsSync(dir)) return undefined
  return readdirSync(dir)
    .filter((file) => file.endsWith(".jsonl"))
    .map((file) => join(dir, file))
    .sort((newer, older) => statSync(older).mtimeMs - statSync(newer).mtimeMs)
    .find((file) => findMarkers(readResponses(file)).length > 0)
}

export const calledAt = (sessionEntries, toolUseId) =>
  toolUseId === undefined
    ? undefined
    : sessionEntries.find((entry) =>
        toolUses(entry).some((block) => block.id === toolUseId),
      )?.timestamp

/** A meta file can be read half written, so an unreadable one counts as empty. */
const readMeta = (file) => {
  try {
    return JSON.parse(readFileSync(file, "utf8"))
  } catch {
    return {}
  }
}

/** Date each subagent by the parent's Agent call, not by its first response: that response comes a
 * second or two later, often after the parent has marked the next step. */
const readSubagents = (session, sessionEntries) => {
  const dir = join(session.replace(/\.jsonl$/, ""), "subagents")
  if (!existsSync(dir)) return []
  return readdirSync(dir)
    .filter((file) => file.endsWith(".jsonl"))
    .flatMap((file) => {
      const entries = readResponses(join(dir, file))
      if (entries.length === 0) return []
      const metaFile = join(dir, file.replace(/\.jsonl$/, ".meta.json"))
      const meta = readMeta(metaFile)
      const spawnedAt =
        calledAt(sessionEntries, meta.toolUseId) ?? entries[0].timestamp
      return [{ name: meta.description ?? file, spawnedAt, entries }]
    })
}

if (process.argv[1]?.endsWith("pr-tokens.mjs")) {
  const session = process.argv[2] ?? newestMarkedSession()
  const sessionEntries = session ? readResponses(session) : []
  const markers = findMarkers(sessionEntries)
  if (markers.length === 0) {
    console.error(
      `No "pr-stage:" marker in ${session ?? "a session of this folder"}`,
    )
    process.exit(1)
  }
  console.error(`Read ${session}`)
  console.log(
    toTable(
      tallySteps(
        markers,
        sessionEntries,
        readSubagents(session, sessionEntries),
      ),
    ),
  )
}
