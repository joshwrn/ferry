import type { ReactElement } from "react"
import { CheckIcon } from "lucide-react"
import type { Reading } from "@shared/domain"

import {
  describeTimes,
  progressText,
  STATUS_TEXTS,
} from "@/lib/describe-reading"
import {
  Progress,
  ProgressLabel,
  ProgressValue,
} from "@/components/ui/progress"

/** How far the book is read, across the panel. The bar is white or black, as the one on the cover is in the
 * grid. */
export const ReadingProgress = ({
  reading,
}: {
  reading: Reading
}): ReactElement => {
  const { status, progress } = reading
  const times = describeTimes(reading)
  const timesLine = times && (
    <p className="text-xs text-muted-foreground tabular-nums">{times}</p>
  )
  if (status !== "reading" || progress === null)
    return (
      <div className="my-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <p className="flex items-center gap-1.5 text-sm font-medium">
          {status === "finished" && (
            <CheckIcon aria-hidden="true" className="size-4" />
          )}
          {STATUS_TEXTS[status]}
        </p>
        {timesLine}
      </div>
    )
  return (
    <div className="my-1 flex flex-col gap-2">
      <Progress
        value={progress * 100}
        // One percent still shows as a dot.
        className="gap-y-2 **:data-[slot=progress-indicator]:min-w-1.5 **:data-[slot=progress-indicator]:rounded-full **:data-[slot=progress-indicator]:bg-foreground *:data-[slot=progress-track]:h-1.5 *:data-[slot=progress-track]:bg-foreground/15"
      >
        <ProgressLabel>{STATUS_TEXTS.reading}</ProgressLabel>
        <ProgressValue className="font-medium text-foreground">
          {() => progressText(reading)}
        </ProgressValue>
      </Progress>
      {timesLine}
    </div>
  )
}
