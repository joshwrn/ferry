import type { ReactElement } from "react"
import { CheckIcon } from "lucide-react"
import type { Reading } from "@shared/domain"

import {
  describeTimes,
  progressText,
  STATUS_TEXTS,
} from "@/lib/describe-reading"

/** Three quarters of a circle, open at the bottom. */
const ARC = "M 12.32 43.68 A 22 22 0 1 1 43.68 43.68"

/** How far the book is read, as an arc with the percentage in it. */
export const ReadingProgress = ({
  reading,
}: {
  reading: Reading
}): ReactElement => {
  const isFinished = reading.status === "finished"
  // A book on hold or abandoned has a progress too, and it says nothing.
  const progress = reading.status === "reading" ? reading.progress : null
  const filled = isFinished ? 1 : progress
  const times = describeTimes(reading)
  return (
    <div className="my-1 flex items-center gap-3">
      {filled !== null && (
        // The line of the arc, and not its box, is in line with the cover.
        <div className="relative -ml-1 flex size-14 shrink-0 items-center justify-center">
          <svg
            aria-hidden="true"
            viewBox="0 0 56 56"
            className="absolute inset-0 fill-none stroke-4"
            strokeLinecap="round"
          >
            <path d={ARC} className="stroke-foreground/15" />
            {/* The gap is longer than the arc, so that no second dash starts at its end. */}
            <path
              d={ARC}
              pathLength={100}
              strokeDasharray={`${filled * 100} 200`}
              className="stroke-foreground"
            />
          </svg>
          {isFinished ? (
            <CheckIcon aria-hidden="true" className="size-5" />
          ) : (
            <span className="text-xs font-semibold tabular-nums">
              {progressText(reading)}
            </span>
          )}
        </div>
      )}
      <div className="flex min-w-0 flex-col gap-0.5">
        <p className="text-sm font-medium">{STATUS_TEXTS[reading.status]}</p>
        {times && (
          <p className="text-xs text-muted-foreground tabular-nums">{times}</p>
        )}
      </div>
    </div>
  )
}
