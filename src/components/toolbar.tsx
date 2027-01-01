import type { ReactElement } from "react"
import { SettingsIcon } from "lucide-react"

import { SHORTCUTS } from "@/lib/shortcuts"
import { ShortcutTooltip } from "@/components/shortcut-tooltip"
import { Button } from "@/components/ui/button"

/** The top of the window, which also drags it. The left padding clears the traffic lights
 * (`trafficLightPosition` in `electron/main.ts`). */
export const Toolbar = ({
  onOpenSettings,
}: {
  onOpenSettings: () => void
}): ReactElement => (
  <header className="drag-region flex h-12 shrink-0 items-center justify-end gap-2 pr-3 pl-24">
    <ShortcutTooltip id="openSettings">
      <Button
        variant="ghost"
        size="icon"
        className="no-drag"
        aria-label={SHORTCUTS.openSettings.label}
        onClick={onOpenSettings}
      >
        <SettingsIcon />
      </Button>
    </ShortcutTooltip>
  </header>
)
