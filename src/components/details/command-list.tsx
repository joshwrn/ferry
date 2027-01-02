import type { ReactElement } from "react"

import type { BookCommand } from "@/lib/book-commands"
import { Button } from "@/components/ui/button"

/** The commands of the right-click menu, one below the other beside the cover. */
export const CommandList = ({
  commands,
}: {
  commands: BookCommand[]
}): ReactElement => (
  <div className="flex flex-col items-start">
    {commands.map(({ icon: Icon, label, run, isDestructive }) => (
      <Button
        key={label}
        variant={isDestructive ? "ghost-destructive" : "ghost"}
        size="sm"
        disabled={run === null}
        title={label}
        className="max-w-full min-w-0 shrink gap-2 px-2 font-normal text-muted-foreground"
        onClick={() => run?.()}
      >
        <Icon />
        <span className="truncate">{label}</span>
      </Button>
    ))}
  </div>
)
