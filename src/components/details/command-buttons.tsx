import type { ReactElement } from "react"

import type { BookCommand } from "@/lib/book-commands"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

/** The commands of the right-click menu as a row of icons, for a panel without fields. */
export const CommandButtons = ({
  commands,
}: {
  commands: BookCommand[]
}): ReactElement => (
  <div className="flex items-center gap-0.5">
    {commands.map(({ icon: Icon, label, run, isDestructive }) => (
      <Tooltip key={label}>
        <TooltipTrigger
          render={
            <Button
              variant={isDestructive ? "ghost-destructive" : "ghost"}
              size="icon"
              aria-label={label}
              // Not `disabled`, so that the tooltip can still say what it is. `focusableWhenDisabled` would
              // keep Escape from the panel.
              aria-disabled={run === null}
              className="text-muted-foreground aria-disabled:opacity-50"
              onClick={() => run?.()}
            />
          }
        >
          <Icon />
        </TooltipTrigger>
        <TooltipContent side="bottom">{label}</TooltipContent>
      </Tooltip>
    ))}
  </div>
)
