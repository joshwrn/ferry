import { Fragment, type ReactElement, type ReactNode } from "react"

import type { BookCommand } from "@/lib/book-commands"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import { Kbd } from "@/components/ui/kbd"

/** The right-click menu of the selected books. */
export const BookMenu = ({
  commands,
  children,
}: {
  commands: BookCommand[]
  children: ReactNode
}): ReactElement => (
  <ContextMenu>
    <ContextMenuTrigger className="flex min-h-0 min-w-0 flex-1 flex-col">
      {children}
    </ContextMenuTrigger>
    <ContextMenuContent>
      {commands.map(({ icon: Icon, label, run, keys, isDestructive }) => (
        <Fragment key={label}>
          {isDestructive && <ContextMenuSeparator />}
          <ContextMenuItem
            variant={isDestructive ? "destructive" : "default"}
            disabled={run === null}
            onClick={() => run?.()}
          >
            <Icon />
            {label}
            {keys && <Kbd keys={keys} className="ml-auto" />}
          </ContextMenuItem>
        </Fragment>
      ))}
    </ContextMenuContent>
  </ContextMenu>
)
