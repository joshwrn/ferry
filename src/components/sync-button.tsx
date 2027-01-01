import { useState, type ReactElement } from "react"
import { useMutation } from "@tanstack/react-query"
import { CheckIcon, RefreshCwIcon, SquareIcon } from "lucide-react"
import {
  needsSending,
  type Activity,
  type Book,
  type KindleStatus,
} from "@shared/domain"

import { labelOf } from "@/lib/activity"
import { countBooks } from "@/lib/count-books"
import { stopSending, useIsSending, useSendBooks } from "@/lib/send-books"
import { useShortcut } from "@/lib/shortcuts"
import { ShortcutTooltip } from "@/components/shortcut-tooltip"
import { Button } from "@/components/ui/button"

/** Why there is nothing to press, or null when a Sync can start. */
const whyNot = (
  { folder, foundFolder, isConnected, problem }: KindleStatus,
  waiting: number,
  activity: Activity | null,
): string | null => {
  if (foundFolder) return "Choose “Use it” below to sync with this Kindle"
  if (!folder) return "No Kindle yet"
  if (!isConnected) return "Connect your Kindle to sync"
  if (problem) return problem
  // A Sync would wait for this one. Filling in lets it through.
  if (activity?.task === "add") return `${labelOf(activity)}…`
  return waiting === 0 ? "Nothing to send" : null
}

const syncLabel = (waiting: number, isKnown: boolean): string => {
  if (waiting > 0) return `Sync ${countBooks(waiting)}`
  return isKnown ? "Up to date" : "Sync"
}

/** One button that says what it will do. It always means every book, whatever is selected. */
export const SyncButton = ({
  books,
  kindle,
  activity,
  saveDetails,
}: {
  books: Book[]
  kindle: KindleStatus
  activity: Activity | null
  saveDetails: () => Promise<boolean>
}): ReactElement => {
  const sendBooks = useSendBooks(saveDetails)
  const stop = useMutation({ mutationFn: stopSending })
  // Main looks at both sides before it says that it is busy, and that can take a while.
  const isSending = useIsSending() || activity?.task === "send"
  const [isStopping, setStopping] = useState(false)
  if (isStopping && !isSending) setStopping(false)

  const waiting = books.filter(needsSending).length
  const reason = whyNot(kindle, waiting, activity)
  const canSync = reason === null && !isSending
  const sync = (): void => sendBooks.mutate(() => window.api.sync())
  useShortcut("sync", canSync ? sync : null)

  // The same elements as below, so that React keeps the button and the keyboard stays on it.
  if (isSending)
    return (
      <ShortcutTooltip id="sync" reason="Stop after this book">
        <Button
          variant="outline"
          disabled={isStopping}
          focusableWhenDisabled
          className="aria-disabled:text-muted-foreground"
          onKeyDown={(event) => {
            // Enter can still be down from starting the Sync.
            if (event.repeat) event.preventDefault()
          }}
          onClick={({ detail }) => {
            // The second half of a double click on Sync lands here.
            if (detail > 1) return
            setStopping(true)
            stop.mutate()
          }}
        >
          <SquareIcon className="size-3.5 fill-current" />
          {isStopping ? "Stopping…" : "Stop"}
        </Button>
      </ShortcutTooltip>
    )

  const isKnown =
    kindle.problem === null &&
    (kindle.isConnected || kindle.lastSeenAt !== null)
  return (
    <ShortcutTooltip id="sync" reason={reason}>
      <Button
        variant={canSync ? "default" : "ghost"}
        disabled={!canSync}
        // So that the tooltip can still say why it is off.
        focusableWhenDisabled
        className="tabular-nums aria-disabled:text-muted-foreground aria-disabled:hover:bg-transparent dark:aria-disabled:hover:bg-transparent"
        onClick={sync}
      >
        {isKnown && waiting === 0 ? <CheckIcon /> : <RefreshCwIcon />}
        {syncLabel(waiting, isKnown)}
      </Button>
    </ShortcutTooltip>
  )
}
