import type { ReactElement } from "react"

import type { BookCommand } from "@/lib/book-commands"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

/** The commands of the right-click menu, as a row of buttons. */
export const CommandButtons = ({
  commands,
  className,
}: {
  commands: BookCommand[]
  className?: string
}): ReactElement => (
  <div className={cn("flex items-center gap-0.5", className)}>
    {commands.map(({ icon: Icon, label, run, isDestructive }) => (
      <Tooltip key={label}>
        <TooltipTrigger
          render={
            <Button
              variant={isDestructive ? "ghost-destructive" : "ghost"}
              size="icon"
              aria-label={label}
              disabled={run === null}
              // So that the tooltip can still say what it is.
              focusableWhenDisabled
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
