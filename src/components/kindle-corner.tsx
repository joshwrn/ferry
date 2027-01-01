import type { ReactElement } from "react"
import { useMutation } from "@tanstack/react-query"
import { LogOutIcon, TabletIcon } from "lucide-react"
import type { KindleStatus } from "@shared/domain"

import { formatSeen } from "@/lib/format-seen"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

const formatSize = (bytes: number): string =>
  bytes < 1e9
    ? `${Math.floor(bytes / 1e6)} MB`
    : `${(bytes / 1e9).toLocaleString(undefined, { maximumFractionDigits: 1 })} GB`

const describe = ({
  folder,
  isConnected,
  problem,
  freeSpace,
  lastSeenAt,
  foundFolder,
}: KindleStatus): string => {
  if (foundFolder) return "Kindle found"
  if (!folder) return "No Kindle yet"
  if (problem) return "Kindle cannot be read"
  if (isConnected)
    return freeSpace === null
      ? "Kindle connected"
      : `Kindle, ${formatSize(freeSpace)} free`
  return lastSeenAt === null
    ? "Kindle not connected"
    : `Kindle last seen ${formatSeen(lastSeenAt)}`
}

/** What the status bar says about the Kindle, and what to do with it. */
export const KindleCorner = ({
  kindle,
}: {
  kindle: KindleStatus
}): ReactElement => {
  const open = useMutation({ mutationFn: () => window.api.openKindle() })
  const eject = useMutation({ mutationFn: () => window.api.ejectKindle() })
  const accept = useMutation({
    mutationFn: () => window.api.acceptFoundKindle(),
  })
  const text = describe(kindle)

  return (
    <span
      className={cn(
        "flex items-center gap-1",
        // The text of the last button, and not its edge, is in line with the covers.
        kindle.isConnected && "-mr-2.5",
      )}
    >
      {kindle.isConnected ? (
        <Button
          variant="ghost"
          size="xs"
          // The text gives way in a narrow window.
          title={`${kindle.problem ?? text}\nOpen in Finder`}
          className="min-w-0 shrink"
          onClick={() => open.mutate()}
        >
          <TabletIcon />
          <span className="truncate">{text}</span>
        </Button>
      ) : (
        <span className="truncate" title={text}>
          {text}
        </span>
      )}
      {kindle.foundFolder && (
        <Button
          variant="outline"
          size="xs"
          className="ml-1"
          title={kindle.foundFolder}
          disabled={accept.isPending}
          onClick={() => accept.mutate()}
        >
          Use it
        </Button>
      )}
      {kindle.canEject && (
        <Button
          variant="ghost"
          size="xs"
          disabled={eject.isPending}
          onClick={() => eject.mutate()}
        >
          <LogOutIcon />
          Eject
        </Button>
      )}
    </span>
  )
}
