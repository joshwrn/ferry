const DAY = 24 * 60 * 60 * 1000

const startOfDay = (time: number): number => new Date(time).setHours(0, 0, 0, 0)

/** When something was last seen: "today at 19:05", "yesterday at 8:00", "on 3 March". */
export const formatSeen = (time: number, now = Date.now()): string => {
  const date = new Date(time)
  // Half a day, because a day is an hour shorter when the clocks change.
  const isYesterday =
    startOfDay(time) < startOfDay(now) &&
    startOfDay(time) > startOfDay(now) - 1.5 * DAY
  if (startOfDay(time) < startOfDay(now) && !isYesterday)
    return `on ${date.toLocaleDateString(undefined, { dateStyle: "medium" })}`

  const clock = date.toLocaleTimeString(undefined, { timeStyle: "short" })
  return `${isYesterday ? "yesterday" : "today"} at ${clock}`
}
