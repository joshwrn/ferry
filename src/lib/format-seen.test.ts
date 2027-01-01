import { expect, it } from "vitest"

import { formatSeen } from "@/lib/format-seen"

const NOW = new Date(2026, 2, 30, 9, 0).getTime()

it.each([
  [new Date(2026, 2, 30, 0, 5), /^today at /],
  // The clocks change in the night before, in much of the world.
  [new Date(2026, 2, 29, 23, 55), /^yesterday at /],
  [new Date(2026, 2, 29, 0, 0), /^yesterday at /],
  [new Date(2026, 2, 28, 23, 59), /^on .*28/],
  [new Date(2026, 2, 31, 8, 0), /^on .*31/],
])("says when %s was", (time, text) => {
  expect(formatSeen(time.getTime(), NOW)).toMatch(text)
})
