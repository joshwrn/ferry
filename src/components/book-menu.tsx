import type { ReactElement, ReactNode } from "react"
import { FolderSearchIcon, Trash2Icon } from "lucide-react"
import type { Book } from "@shared/domain"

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
  books,
  onTrash,
  children,
}: {
  books: Book[]
  onTrash: () => void
  children: ReactNode
}): ReactElement => {
  const [first] = books

  return (
    <ContextMenu>
      <ContextMenuTrigger className="flex min-h-0 flex-1 flex-col">
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem
          disabled={books.length !== 1}
          onClick={() => first && window.api.showInFinder(first.id)}
        >
          <FolderSearchIcon />
          Show in Finder
        </ContextMenuItem>
        <ContextMenuSeparator />
        <ContextMenuItem variant="destructive" onClick={onTrash}>
          <Trash2Icon />
          Move to Trash…
          <Kbd keys="Mod-Backspace" className="ml-auto" />
        </ContextMenuItem>
      </ContextMenuContent>
    </ContextMenu>
  )
}
