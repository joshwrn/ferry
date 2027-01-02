import type { ReactElement } from "react"

import type { BookCommand } from "@/lib/book-commands"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

/** The commands of the right-click menu, one below the other. They share a surface as tall as the cover beside it, so
 * that the two are a pair. */
export const CommandList = ({
  commands,
}: {
  commands: BookCommand[]
}): ReactElement => (
  <div className="flex h-full flex-col rounded-md bg-foreground/4 p-1 dark:bg-foreground/6">
    {commands.map(({ icon: Icon, label, run, isDestructive }) => (
      <Button
        key={label}
        variant={isDestructive ? "ghost-destructive" : "ghost"}
        size="sm"
        disabled={run === null}
        title={label}
        className={cn(
          "min-h-7 w-full min-w-0 flex-1 justify-start gap-2 rounded-sm px-1.5 font-normal not-hover:text-foreground not-hover:[&_svg]:text-muted-foreground",
          !isDestructive && "hover:bg-foreground/8 dark:hover:bg-foreground/10",
        )}
        onClick={() => run?.()}
      >
        <Icon />
        <span className="truncate">{label}</span>
      </Button>
    ))}
  </div>
)
