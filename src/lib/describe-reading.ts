import type { Reading, ReadingStatus } from "@shared/domain"

import { formatSeen } from "@/lib/format-seen"

export const STATUS_TEXTS: Record<ReadingStatus, string> = {
  reading: "Reading",
  onHold: "On hold",
  finished: "Finished",
  abandoned: "Abandoned",
}

const PERCENT = new Intl.NumberFormat(undefined, { style: "percent" })

/** How far a book is, from 0 to 1. One that is not being read has a progress too, and it says nothing. */
export const progressOf = ({ status, progress }: Reading): number | null =>
  status === "reading" ? progress : null

const percentOf = (reading: Reading): string | null => {
  const progress = progressOf(reading)
  if (progress === null) return null
  // Only the last page is 100%.
  return PERCENT.format(progress < 1 ? Math.min(progress, 0.99) : 1)
}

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
  const last = lastReadAt && formatSeen(lastReadAt, now)
  if (!secondsRead) return last ? `Last read ${last}` : null
  const total = `Read for ${formatTime(secondsRead)}`
  return last ? `${total}, last ${last}` : total
}
