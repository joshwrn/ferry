import type { ReactElement } from "react"
import { useMutation } from "@tanstack/react-query"
import { CheckIcon, RefreshCwIcon, SquareIcon } from "lucide-react"
import {
  needsSending,
  type Activity,
  type Book,
  type KindleStatus,
} from "@shared/domain"

import { countBooks } from "@/lib/count-books"
import { useSendBooks } from "@/lib/send-books"
import { useShortcut } from "@/lib/shortcuts"
import { ShortcutTooltip } from "@/components/shortcut-tooltip"
import { Button } from "@/components/ui/button"

/** Why there is nothing to press, or null when a Sync can start. */
const whyNot = ({
  folder,
  isConnected,
  problem,
  foundFolder,
}: KindleStatus): string | null => {
  if (foundFolder) return "Choose “Use it” below to sync with this Kindle"
  if (!folder) return "No Kindle yet"
  return isConnected ? problem : "Connect your Kindle to sync"
}

const labelOf = (waiting: number, isKnown: boolean): string => {
  if (waiting > 0) return `Sync ${countBooks(waiting)}`
  return isKnown ? "Up to date" : "Sync"
}

/** One button that says what it will do. It always means every book, whatever is selected. */
export const SyncButton = ({
  books,
  kindle,
  activity,
}: {
  books: Book[]
  kindle: KindleStatus
  activity: Activity | null
}): ReactElement => {
  const sendBooks = useSendBooks()
  const stop = useMutation({ mutationFn: () => window.api.stopSending() })
  const waiting = books.filter(needsSending).length
  const reason = whyNot(kindle)
  const canSync = reason === null && waiting > 0 && !activity
  const sync = (): void => sendBooks.mutate(() => window.api.sync())
  useShortcut("sync", canSync ? sync : null)

  if (activity?.canStop)
    return (
      <Button variant="outline" onClick={() => stop.mutate()}>
        <SquareIcon className="size-3.5 fill-current" />
        Stop
      </Button>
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
        className="tabular-nums aria-disabled:text-muted-foreground aria-disabled:hover:bg-transparent"
        onClick={sync}
      >
        {isKnown && waiting === 0 ? <CheckIcon /> : <RefreshCwIcon />}
        {labelOf(waiting, isKnown)}
      </Button>
    </ShortcutTooltip>
  )
}
