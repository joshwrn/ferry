import type { ReactElement } from "react"

import type { BookCommand } from "@/lib/book-commands"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

/** The commands of the right-click menu, as round icons with a word below each. A panel that is too narrow for
 * one row has three in each. */
export const CommandRow = ({
  commands,
}: {
  commands: BookCommand[]
}): ReactElement => (
  <div className="@container my-1">
    <div className="flex flex-wrap justify-center gap-y-3">
      {commands.map(({ icon: Icon, label, word, run, isDestructive }) => (
        <Button
          key={label}
          variant="ghost"
          disabled={run === null}
          aria-label={label}
          title={label}
          className="group h-auto w-1/3 min-w-13 flex-col gap-1.5 rounded-lg p-0 font-normal hover:bg-transparent @min-[20rem]:w-auto @min-[20rem]:flex-1 dark:hover:bg-transparent"
          onClick={() => run?.()}
        >
          <span
            className={cn(
              "flex size-9 items-center justify-center rounded-full bg-foreground/6 transition-colors dark:bg-foreground/10",
              isDestructive
                ? "group-hover:bg-destructive/15 group-hover:text-destructive dark:group-hover:bg-destructive/25"
                : "group-hover:bg-foreground/12 dark:group-hover:bg-foreground/20",
            )}
          >
            <Icon />
          </span>
          <span className="text-[0.6875rem] leading-none text-muted-foreground group-hover:text-foreground">
            {word}
          </span>
        </Button>
      ))}
    </div>
  </div>
)
