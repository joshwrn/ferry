import { type ReactElement, useEffect, useRef, useState } from "react"

import type { BookCommand } from "@/lib/book-commands"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

const isShown = (element: HTMLElement | null): boolean =>
  element !== null && element.getClientRects().length > 0

const CommandItem = ({
  command: { icon: Icon, label, word, run, isDestructive },
}: {
  command: BookCommand
}): ReactElement => {
  const wordElement = useRef<HTMLSpanElement>(null)
  const [isTooltipOpen, setIsTooltipOpen] = useState(false)

  // The words can come back while the tooltip is open, as the window grows.
  useEffect(() => {
    if (!isTooltipOpen || !wordElement.current) return
    const observer = new ResizeObserver(() => {
      if (isShown(wordElement.current)) setIsTooltipOpen(false)
    })
    observer.observe(wordElement.current)
    return () => observer.disconnect()
  }, [isTooltipOpen])

  return (
    <Tooltip
      open={isTooltipOpen}
      onOpenChange={(isOpen) =>
        setIsTooltipOpen(isOpen && !isShown(wordElement.current))
      }
    >
      <TooltipTrigger
        render={
          <Button
            variant={isDestructive ? "ghost-destructive" : "ghost"}
            aria-label={label}
            // Not `disabled`, so that the tooltip can still say what it is. `focusableWhenDisabled` would
            // keep Escape and the keys of Save from the form.
            aria-disabled={run === null}
            className={cn(
              "@container h-auto min-h-9 min-w-0 flex-1 flex-col px-0 py-1.5 font-normal text-muted-foreground aria-disabled:opacity-50",
              !isDestructive &&
                "hover:bg-foreground/8 dark:hover:bg-foreground/10",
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
          className="hidden text-[0.6875rem] leading-none @min-[3.5rem]:block"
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
export const CommandBar = ({
  commands,
}: {
  commands: BookCommand[]
}): ReactElement => (
  <div className="my-1 flex rounded-full bg-foreground/3 p-1 dark:bg-foreground/5">
    {commands.map((command) => (
      <CommandItem key={command.label} command={command} />
    ))}
  </div>
)
