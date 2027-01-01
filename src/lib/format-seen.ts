const DAY = 24 * 60 * 60 * 1000

const startOfDay = (time: number): number => new Date(time).setHours(0, 0, 0, 0)

/** When something was last seen: "today at 19:05", "yesterday at 8:00", "on 3 Mar 2026". */
export const formatSeen = (time: number, now = Date.now()): string => {
  const date = new Date(time)
  // Rounded, because a day is an hour shorter or longer when the clocks change.
  const daysAgo = Math.round((startOfDay(now) - startOfDay(time)) / DAY)
  // The clock of a Kindle can be ahead.
  if (daysAgo > 1 || daysAgo < 0)
    return `on ${date.toLocaleDateString(undefined, { dateStyle: "medium" })}`

  const clock = date.toLocaleTimeString(undefined, { timeStyle: "short" })
  return `${daysAgo === 1 ? "yesterday" : "today"} at ${clock}`
}
