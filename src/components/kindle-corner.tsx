import type { ReactElement } from "react"
import { useMutation } from "@tanstack/react-query"
import { LogOutIcon } from "lucide-react"
import type { KindleStatus } from "@shared/domain"

import { formatSeen } from "@/lib/format-seen"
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

/** What the status bar says about the Kindle, and the one thing to do with it. */
export const KindleCorner = ({
  kindle,
}: {
  kindle: KindleStatus
}): ReactElement => {
  const eject = useMutation({ mutationFn: () => window.api.ejectKindle() })
  const accept = useMutation({
    mutationFn: () => window.api.acceptFoundKindle(),
  })
  const text = describe(kindle)

  return (
    <span className="flex items-center gap-2">
      <span className="truncate" title={kindle.problem ?? text}>
        {text}
      </span>
      {kindle.foundFolder && (
        <Button
          variant="outline"
          size="xs"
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
          // Its text, and not its edge, is in line with the covers.
          className="-mr-2.5"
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
