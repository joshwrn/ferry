import type { Reading, ReadingStatus } from "@shared/domain"

import { formatSeen } from "@/lib/format-seen"

export const STATUS_TEXTS: Record<ReadingStatus, string> = {
  reading: "Reading",
  onHold: "On hold",
  finished: "Finished",
  abandoned: "Abandoned",
}

const PERCENT = new Intl.NumberFormat(undefined, { style: "percent" })

/** A book that is not being read has a progress too, and it says nothing. */
const percentOf = ({ status, progress }: Reading): string | null =>
  status === "reading" && progress !== null
    ? // Only the last page is 100%.
      PERCENT.format(progress < 1 ? Math.min(progress, 0.99) : 1)
    : null

/** How far a book is, in a word: "55%" or "Finished". */
export const progressText = (reading: Reading): string =>
  percentOf(reading) ?? STATUS_TEXTS[reading.status]

const formatTime = (seconds: number): string => {
  const minutes = Math.max(1, Math.round(seconds / 60))
  if (minutes < 60) return `${minutes} min`
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  // The minutes say nothing about a book that took days.
  return hours >= 10 || rest === 0
    ? `${Math.round(minutes / 60).toLocaleString()} h`
    : `${hours} h ${rest} min`
}

/** "Reading · 55%". */
export const describeStatus = (reading: Reading): string =>
  [STATUS_TEXTS[reading.status], percentOf(reading)].filter(Boolean).join(" · ")

/** "Read for 48 min, last yesterday at 19:05". Null when KOReader says neither. */
export const describeTimes = (
  { secondsRead, lastReadAt }: Reading,
  now = Date.now(),
): string | null => {
  const total = secondsRead && `Read for ${formatTime(secondsRead)}`
  const last = lastReadAt && formatSeen(lastReadAt, now)
  if (total && last) return `${total}, last ${last}`
  return total || (last ? `Last read ${last}` : null)
}
