import { type ReactElement, useRef, useState } from "react"

import type { BookCommand } from "@/lib/book-commands"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

const CommandItem = ({
  command: { icon: Icon, label, word, run, isDestructive },
}: {
  command: BookCommand
}): ReactElement => {
  const wordElement = useRef<HTMLSpanElement>(null)
  const [isTooltipOpen, setIsTooltipOpen] = useState(false)
  const isIconOnly = () => wordElement.current?.getClientRects().length === 0
  return (
    <Tooltip
      open={isTooltipOpen}
      onOpenChange={(isOpen) => setIsTooltipOpen(isOpen && isIconOnly())}
    >
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            aria-label={label}
            disabled={run === null}
            // So that the tooltip can still say what it is.
            focusableWhenDisabled
            className={cn(
              "group @container h-auto min-h-9 min-w-0 flex-1 flex-col gap-1.5 rounded-full px-0 py-1.5 font-normal aria-disabled:opacity-50",
              isDestructive
                ? "hover:bg-destructive/15 hover:text-destructive dark:hover:bg-destructive/25"
                : "hover:bg-foreground/8 dark:hover:bg-foreground/10",
            )}
            onClick={() => run?.()}
          />
        }
      >
        <Icon />
        {/* The buttons are as wide as each other, so the words come and go together. The longest, "Reviews",
            sets the width that they need. */}
        <span
          ref={wordElement}
          className="hidden text-[0.6875rem] leading-none text-muted-foreground group-hover:text-inherit @min-[3.5rem]:block"
        >
          {word}
        </span>
      </TooltipTrigger>
      <TooltipContent side="bottom">{label}</TooltipContent>
    </Tooltip>
  )
}

/** The commands of the right-click menu on one bar, all equally wide, as icons with a word below each. Without
 * the words, each has a tooltip. */
export const CommandRow = ({
  commands,
}: {
  commands: BookCommand[]
}): ReactElement => (
  <div className="my-1 flex rounded-full bg-foreground/4 p-1 dark:bg-foreground/8">
    {commands.map((command) => (
      <CommandItem key={command.label} command={command} />
    ))}
  </div>
)
