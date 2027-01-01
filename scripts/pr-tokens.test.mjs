import assert from "node:assert/strict"

import { describe, it } from "vitest"

import { calledAt, findMarkers, tallySteps, toTable } from "./pr-tokens.mjs"

const bash = (command, at) => ({
  timestamp: at,
  message: {
    role: "assistant",
    content: [{ type: "tool_use", input: { command } }],
  },
})

const marker = (name, at) => bash(`echo "pr-stage: ${name}"`, at)

const response = (
  id,
  at,
  output,
  { model = "claude-opus-5-5", effort = "medium", usage = {} } = {},
) => ({
  timestamp: at,
  effort,
  message: {
    id,
    model,
    role: "assistant",
    content: [{ type: "text" }],
    usage: {
      input_tokens: 1,
      cache_creation_input_tokens: 10,
      cache_read_input_tokens: 100,
      output_tokens: output,
      ...usage,
    },
  },
})

/** Each row's cells as text, so a test does not depend on the table's attributes. */
const cellsOf = (table) =>
  table
    .split("\n")
    .filter((line) => line.startsWith("<tr>"))
    .map((line) =>
      [...line.matchAll(/<t[dh][^>]*>(.*?)<\/t[dh]>/g)].map((cell) => cell[1]),
    )

describe("pr-tokens", () => {
  it("gives each response to the last step that began before it, once per message id", () => {
    const entries = [
      response("before", "2026-01-01T00:00:00Z", 999),
      marker("2 code-review", "2026-01-01T00:01:00Z"),
      response("a", "2026-01-01T00:02:00Z", 5),
      response("a", "2026-01-01T00:02:01Z", 5),
      marker("3 fix", "2026-01-01T00:03:00Z"),
      response("b", "2026-01-01T00:04:00Z", 7),
    ]
    const steps = tallySteps(findMarkers(entries), entries, [])
    assert.deepEqual(
      steps.map(({ name, output }) => ({ name, output })),
      [
        { name: "2 code-review", output: 5 },
        { name: "3 fix", output: 7 },
      ],
    )
    assert.deepEqual(cellsOf(toTable(steps)).at(-1), [
      "All",
      "",
      "",
      "3m 0s",
      "2",
      "20",
      "200",
      "12",
      "$0.00",
    ])
  })

  it("counts the response that writes a marker once, in the marker's step", () => {
    const entries = [
      marker("6 fix", "2026-01-01T00:01:00Z"),
      response("thinks then marks", "2026-01-01T00:02:00Z", 5),
      marker("7 commit", "2026-01-01T00:02:01Z"),
      response("thinks then marks", "2026-01-01T00:02:01Z", 5),
    ]
    const [fix, commit] = tallySteps(findMarkers(entries), entries, [])
    assert.equal(fix.output, 0)
    assert.equal(commit.output, 5)
  })

  it("counts the response that writes the first marker", () => {
    const entries = [
      response("opens the run", "2026-01-01T00:00:00Z", 5),
      marker("1 commit", "2026-01-01T00:00:01Z"),
      response("opens the run", "2026-01-01T00:00:01Z", 5),
    ]
    const [commit] = tallySteps(findMarkers(entries), entries, [])
    assert.equal(commit.output, 5)
  })

  it("names every model and effort that answered in a step", () => {
    const entries = [
      marker("3 fix", "2026-01-01T00:01:00Z"),
      response("a", "2026-01-01T00:02:00Z", 5),
      response("b", "2026-01-01T00:03:00Z", 5, {
        model: "claude-sonnet-5-5",
        effort: "high",
      }),
      response("c", "2026-01-01T00:04:00Z", 5),
    ]
    const [fix] = tallySteps(findMarkers(entries), entries, [])
    assert.equal(fix.model, "opus, sonnet")
    assert.equal(fix.effort, "medium, high")
  })

  it("gives a subagent its own row under the step that spawned it, though it runs past the next marker", () => {
    const entries = [
      marker("5 find-bugs", "2026-01-01T00:01:00Z"),
      response("main", "2026-01-01T00:01:30Z", 3),
      marker("6 fix", "2026-01-01T00:03:00Z"),
    ]
    const findBugs = {
      name: "Find bugs on branch",
      spawnedAt: "2026-01-01T00:02:00Z",
      entries: [
        response("s1", "2026-01-01T00:03:30Z", 5, {
          model: "claude-sonnet-5-5",
        }),
        response("s2", "2026-01-01T00:04:00Z", 7, {
          model: "claude-sonnet-5-5",
        }),
      ],
    }
    const [step5, step6] = tallySteps(findMarkers(entries), entries, [findBugs])
    assert.equal(step5.output, 3)
    assert.deepEqual(
      step5.subagents.map(({ name, output }) => ({ name, output })),
      [{ name: "Find bugs on branch", output: 12 }],
    )
    assert.deepEqual(step6.subagents, [])
    assert.deepEqual(cellsOf(toTable([step5, step6]))[2], [
      "↳ Find bugs on branch",
      "sonnet",
      "medium",
      "2m 0s",
      "2",
      "20",
      "200",
      "12",
      "$0.00",
    ])
  })

  it("takes a marker at the start of a command, not a command that mentions one", () => {
    const entries = [
      bash(
        'grep "pr-stage:" .claude/skills/pr/SKILL.md',
        "2026-01-01T00:00:00Z",
      ),
      bash(
        'echo "pr-stage: 1 commit"; git status\ngit fetch origin',
        "2026-01-01T00:01:00Z",
      ),
    ]
    assert.deepEqual(
      findMarkers(entries).map((each) => each.name),
      ["1 commit"],
    )
  })

  it("finds when the call with an id was made, and nothing for a missing id", () => {
    const entries = [
      response("text", "2026-01-01T00:00:00Z", 1),
      {
        timestamp: "2026-01-01T00:01:00Z",
        message: {
          role: "assistant",
          content: [
            { type: "tool_use", input: {} },
            { type: "tool_use", id: "toolu_1", input: {} },
          ],
        },
      },
    ]
    assert.equal(calledAt(entries, "toolu_1"), "2026-01-01T00:01:00Z")
    assert.equal(calledAt(entries, undefined), undefined)
  })

  it("reads only the latest run of the skill in a session", () => {
    const entries = [
      marker("1 commit", "2026-01-01T00:00:00Z"),
      marker("2 review", "2026-01-01T00:01:00Z"),
      marker("1 commit", "2026-01-01T00:02:00Z"),
      marker("2 review", "2026-01-01T00:03:00Z"),
    ]
    assert.deepEqual(
      findMarkers(entries).map((each) => each.at),
      ["2026-01-01T00:02:00Z", "2026-01-01T00:03:00Z"],
    )
  })

  it("prices each response by its model, its cache writes and its prompt's length", () => {
    const million = (count) => count * 1_000_000
    const entries = [
      marker("2 code-review", "2026-01-01T00:00:00Z"),
      response("opus", "2026-01-01T00:01:00Z", million(1), {
        usage: {
          input_tokens: million(1),
          cache_creation_input_tokens: million(2),
          cache_creation: { ephemeral_1h_input_tokens: million(1) },
          cache_read_input_tokens: million(10),
        },
      }),
      marker("3 fix", "2026-01-01T00:02:00Z"),
      response("long haiku", "2026-01-01T00:03:00Z", million(1), {
        model: "claude-haiku-5-5",
        usage: {
          input_tokens: million(1),
          cache_creation_input_tokens: 0,
          cache_read_input_tokens: 0,
        },
      }),
      marker("4 commit", "2026-01-01T00:04:00Z"),
      response("unpriced", "2026-01-01T00:05:00Z", 1, {
        model: "claude-opus-4-1",
      }),
    ]
    const [review, fix, commit] = tallySteps(findMarkers(entries), entries, [])
    // Opus: 1M input at $4, 1M 5-minute writes at $5, 1M 1-hour writes at $8, 10M reads at $0.20,
    // 1M output at $20.
    assert.equal(review.cost, 4 + 5 + 8 + 2 + 20)
    // Haiku past 100K: five times $0.10 input and $0.50 output.
    assert.equal(fix.cost, 0.5 + 2.5)
    assert.ok(Number.isNaN(commit.cost))
    assert.equal(cellsOf(toTable([review, fix, commit]))[3].at(-1), "?")
  })

  it("prices the current Opus and Sonnet, and the Sonnet before it", () => {
    const costOfMillions = (model) => {
      const entries = [
        marker("3 fix", "2026-01-01T00:00:00Z"),
        response("a", "2026-01-01T00:01:00Z", 1_000_000, {
          model,
          usage: {
            input_tokens: 1_000_000,
            cache_creation_input_tokens: 0,
            cache_read_input_tokens: 10_000_000,
          },
        }),
      ]
      return tallySteps(findMarkers(entries), entries, [])[0].cost
    }
    // 1M input, 10M cache reads, 1M output.
    assert.equal(costOfMillions("claude-opus-5-6"), 4 + 2 + 20)
    assert.equal(costOfMillions("claude-sonnet-5-6"), 2 + 1 + 10)
    assert.equal(costOfMillions("claude-sonnet-5-5"), 2 + 1 + 10)
  })

  it("prices and names a model id with a context suffix, and a response with no tokens at nothing", () => {
    const entries = [
      marker("1 commit", "2026-01-01T00:00:00Z"),
      response("suffixed", "2026-01-01T00:01:00Z", 1_000_000, {
        model: "claude-opus-5-5[1m]",
        usage: {
          input_tokens: 0,
          cache_creation_input_tokens: 0,
          cache_read_input_tokens: 0,
        },
      }),
      response("synthetic", "2026-01-01T00:02:00Z", 0, {
        model: "<synthetic>",
        usage: {
          input_tokens: 0,
          cache_creation_input_tokens: 0,
          cache_read_input_tokens: 0,
        },
      }),
    ]
    const [commit] = tallySteps(findMarkers(entries), entries, [])
    assert.equal(commit.cost, 20)
    assert.equal(commit.model, "opus, <synthetic>")
  })

  it("times a step to the next marker, and the last to the session's last response", () => {
    const entries = [
      marker("1 commit", "2026-01-01T00:00:00Z"),
      marker("2 review", "2026-01-01T00:00:45Z"),
      response("last", "2026-01-01T00:02:15Z", 1),
    ]
    const steps = tallySteps(findMarkers(entries), entries, [])
    assert.deepEqual(
      steps.map((step) => step.seconds),
      [45, 90],
    )
    assert.deepEqual(cellsOf(toTable(steps))[2].slice(0, 4), [
      "2 review",
      "opus",
      "medium",
      "1m 30s",
    ])
  })

  it("carries a fraction of a second into the next minute", () => {
    const entries = [
      marker("1 commit", "2026-01-01T00:00:00.000Z"),
      response("last", "2026-01-01T00:01:59.700Z", 1),
    ]
    const steps = tallySteps(findMarkers(entries), entries, [])
    assert.equal(cellsOf(toTable(steps))[1][3], "2m 0s")
  })
})
