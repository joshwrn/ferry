import type { ReactElement } from "react"

import type { BookCommand } from "@/lib/book-commands"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

/** The commands of the right-click menu on one bar, as icons with a word below each. A panel that is too narrow
 * for one row has three in each. */
export const CommandRow = ({
  commands,
}: {
  commands: BookCommand[]
}): ReactElement => (
  <div className="@container my-1">
    <div className="flex flex-wrap justify-center rounded-3xl bg-foreground/4 p-1 @min-[20rem]:rounded-full dark:bg-foreground/8">
      {commands.map(({ icon: Icon, label, word, run, isDestructive }) => (
        <Button
          key={label}
          variant="ghost"
          disabled={run === null}
          aria-label={label}
          title={label}
          className={cn(
            "group h-auto w-1/3 min-w-13 flex-col gap-1.5 rounded-[1.25rem] px-0 py-2 font-normal @min-[20rem]:w-auto @min-[20rem]:flex-1 @min-[20rem]:rounded-full",
            isDestructive
              ? "hover:bg-destructive/15 hover:text-destructive dark:hover:bg-destructive/25"
              : "hover:bg-foreground/8 dark:hover:bg-foreground/10",
          )}
          onClick={() => run?.()}
        >
          <Icon />
          <span className="text-[0.6875rem] leading-none text-muted-foreground group-hover:text-inherit">
            {word}
          </span>
        </Button>
      ))}
    </div>
  </div>
)
