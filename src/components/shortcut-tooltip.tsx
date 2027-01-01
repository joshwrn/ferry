import type { ReactElement } from "react"

import { SHORTCUTS, type ShortcutId } from "@/lib/shortcuts"
import { Kbd } from "@/components/ui/kbd"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

/** A dialog gives the focus back to its button when it closes, and the browser counts that as keyboard
 * focus after Escape. Only Tab means that the user has come to the button. */
let isTabbing = false
window.addEventListener(
  "keydown",
  (event) => {
    isTabbing = event.key === "Tab"
  },
  true,
)

/** A tooltip with the name and the keys of a shortcut, around the button that does the same. A `reason`
 * takes their place while the button is off. */
export const ShortcutTooltip = ({
  id,
  reason = null,
  children,
}: {
  id: ShortcutId
  reason?: string | null
  children: ReactElement<Record<string, unknown>>
}): ReactElement => {
  const { label, keys } = SHORTCUTS[id]

  return (
    <Tooltip
      onOpenChange={(isOpen, details) => {
        if (isOpen && details.reason === "trigger-focus" && !isTabbing)
          details.cancel()
      }}
    >
      <TooltipTrigger render={children} />
      <TooltipContent side="bottom">
        {reason ?? (
          <>
            {label}
            <Kbd keys={keys} />
          </>
        )}
      </TooltipContent>
    </Tooltip>
  )
}
