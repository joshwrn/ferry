import { expect, it } from "vitest"

import { describeReading } from "@/lib/describe-reading"

const NOW = new Date(2026, 11, 31, 12, 0).getTime()
const READING = {
  status: "reading",
  progress: 0.548,
  secondsRead: 2880,
  lastReadAt: new Date(2026, 11, 30, 19, 5).getTime(),
} as const
const NO_TIMES = { secondsRead: null, lastReadAt: null }

it("says how far a book is, how long it took and when it was", () => {
  expect(describeReading(READING, NOW)).toEqual([
    "Reading · 55% · 48 min read",
    expect.stringMatching(/^Last read yesterday at /),
  ])
})

it.each([
  [{ status: "finished", progress: 0.97 }, "Finished"],
  [{ status: "onHold" }, "On hold"],
  [{ status: "abandoned", progress: 0.2 }, "Abandoned"],
  [{ progress: null }, "Reading"],
  [{ progress: 0 }, "Reading · 0%"],
  [{ progress: 0.996 }, "Reading · 99%"],
  [{ progress: 1 }, "Reading · 100%"],
] as const)("leaves out what KOReader does not say: %o", (reading, text) => {
  expect(describeReading({ ...READING, ...NO_TIMES, ...reading })).toEqual([
    text,
  ])
})

it.each([
  [5, "1 min"],
  [3599, "1 h"],
  [4800, "1 h 20 min"],
  [95_760, "27 h"],
  [4_444_444, "1,235 h"],
])("writes %i seconds as %s", (secondsRead, text) => {
  expect(
    describeReading({ ...READING, secondsRead, lastReadAt: null }),
  ).toEqual([`Reading · 55% · ${text} read`])
})
