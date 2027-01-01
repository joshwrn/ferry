import type { ReactElement } from "react"
import { CheckIcon, RefreshCwIcon, SquareIcon } from "lucide-react"
import type { Activity, Book, KindleStatus } from "@shared/domain"

import { countBooks } from "@/lib/count-books"
import { useSendBooks } from "@/lib/send-books"
import { useShortcut } from "@/lib/shortcuts"
import { ShortcutTooltip } from "@/components/shortcut-tooltip"
import { Button } from "@/components/ui/button"

/** Why there is nothing to press, or null when a Sync can start. */
const whyNot = ({ folder, isConnected }: KindleStatus): string | null => {
  if (!folder) return "No Kindle yet"
  return isConnected ? null : "Connect your Kindle to sync"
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
  const waiting = books.filter(
    ({ state }) => state === "missing" || state === "changed",
  ).length
  const reason = whyNot(kindle)
  const canSync = reason === null && waiting > 0 && !activity
  const sync = (): void => sendBooks.mutate(() => window.api.sync())
  useShortcut("sync", canSync ? sync : null)

  if (activity?.canStop)
    return (
      <Button variant="outline" onClick={() => window.api.stopSending()}>
        <SquareIcon className="size-3.5 fill-current" />
        Stop
      </Button>
    )

  const isKnown = kindle.isConnected || kindle.lastSeenAt !== null
  const isUpToDate = isKnown && waiting === 0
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
        {isUpToDate ? <CheckIcon /> : <RefreshCwIcon />}
        {isUpToDate && "Up to date"}
        {!isUpToDate && (waiting > 0 ? `Sync ${countBooks(waiting)}` : "Sync")}
      </Button>
    </ShortcutTooltip>
  )
}
