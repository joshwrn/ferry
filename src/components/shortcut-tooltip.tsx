import type { ReactElement } from "react"

import { SHORTCUTS, type ShortcutId } from "@/lib/shortcuts"
import { Kbd } from "@/components/ui/kbd"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

/** A tooltip with the name and the keys of a shortcut, around the button that does the same. */
export const ShortcutTooltip = ({
  id,
  children,
}: {
  id: ShortcutId
  children: ReactElement<Record<string, unknown>>
}): ReactElement => {
  const { label, keys } = SHORTCUTS[id]

  return (
    <Tooltip>
      <TooltipTrigger render={children} />
      <TooltipContent side="bottom">
        {label}
        <Kbd keys={keys} />
      </TooltipContent>
    </Tooltip>
  )
}
