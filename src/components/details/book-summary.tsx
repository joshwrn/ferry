import type { ReactElement } from "react"
import type { Book } from "@shared/domain"

import { describeStatus, describeTimes } from "@/lib/describe-reading"
import { KINDLE_MARKS } from "@/components/book-marks"

/** How far the book is read, and below that how it is on the Kindle. */
export const BookSummary = ({
  book: { reading, state },
}: {
  book: Book
}): ReactElement | null => {
  const mark = KINDLE_MARKS[state]
  const times = reading && describeTimes(reading)
  if (!reading && !mark) return null

  return (
    <div className="flex flex-col gap-1.5 text-xs text-muted-foreground tabular-nums">
      {reading && (
        <div className="flex flex-col gap-0.5">
          <p className="font-medium text-foreground">
            {describeStatus(reading)}
          </p>
          {times && <p>{times}</p>}
        </div>
      )}
      {mark && (
        <p className="flex items-center gap-1.5">
          <mark.icon aria-hidden="true" className="size-3.5 shrink-0" />
          {mark.label}
        </p>
      )}
    </div>
  )
}
