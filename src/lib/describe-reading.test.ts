import { expect, it } from "vitest"

import { describeStatus, describeTimes } from "@/lib/describe-reading"

const NOW = new Date(2026, 11, 31, 12, 0).getTime()
const READING = {
  status: "reading",
  progress: 0.548,
  secondsRead: 2880,
  lastReadAt: new Date(2026, 11, 30, 19, 5).getTime(),
} as const

it.each([
  [{}, "Reading · 55%"],
  [{ status: "finished", progress: 0.97 }, "Finished"],
  [{ status: "onHold" }, "On hold"],
  [{ status: "abandoned", progress: 0.2 }, "Abandoned"],
  [{ progress: null }, "Reading"],
  [{ progress: 0 }, "Reading · 0%"],
  [{ progress: 0.996 }, "Reading · 99%"],
  [{ progress: 1 }, "Reading · 100%"],
] as const)("says how far a book is: %o", (reading, text) => {
  expect(describeStatus({ ...READING, ...reading })).toBe(text)
})

it("says how long a book took and when that was, or what it knows of the two", () => {
  const none = { secondsRead: null, lastReadAt: null }

  expect(describeTimes(READING, NOW)).toMatch(
    /^Read for 48 min, last yesterday at /,
  )
  expect(describeTimes({ ...READING, secondsRead: null }, NOW)).toMatch(
    /^Last read yesterday at /,
  )
  expect(describeTimes({ ...READING, ...none }, NOW)).toBeNull()
})

it.each([
  [5, "1 min"],
  [3599, "1 h"],
  [4800, "1 h 20 min"],
  [95_760, "27 h"],
  [4_444_444, "1,235 h"],
])("writes %i seconds as %s", (secondsRead, text) => {
  expect(describeTimes({ ...READING, secondsRead, lastReadAt: null })).toBe(
    `Read for ${text}`,
  )
})
