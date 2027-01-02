import type { ReactElement } from "react"

import type { BookCommand } from "@/lib/book-commands"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"

/** The commands of the right-click menu on one bar, all equally wide, as icons with a word below each. */
export const CommandRow = ({
  commands,
}: {
  commands: BookCommand[]
}): ReactElement => (
  <div className="my-1 flex rounded-full bg-foreground/4 p-1 dark:bg-foreground/8">
    {commands.map(({ icon: Icon, label, word, run, isDestructive }) => (
      <Button
        key={label}
        variant="ghost"
        disabled={run === null}
        aria-label={label}
        title={label}
        className={cn(
          "group @container h-auto min-h-9 min-w-0 flex-1 flex-col gap-1.5 rounded-full px-0 py-1.5 font-normal",
          isDestructive
            ? "hover:bg-destructive/15 hover:text-destructive dark:hover:bg-destructive/25"
            : "hover:bg-foreground/8 dark:hover:bg-foreground/10",
        )}
        onClick={() => run?.()}
      >
        <Icon />
        {/* The buttons are as wide as each other, so the words come and go together. The longest, "Goodreads",
            sets the width that they need. */}
        <span className="hidden text-[0.6875rem] leading-none text-muted-foreground group-hover:text-inherit @min-[4.5rem]:block">
          {word}
        </span>
      </Button>
    ))}
  </div>
)
