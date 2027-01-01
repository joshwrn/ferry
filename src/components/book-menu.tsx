import type { ReactElement, ReactNode } from "react"
import {
  FolderSearchIcon,
  LibraryBigIcon,
  ReplaceIcon,
  SendIcon,
  Trash2Icon,
  type LucideIcon,
} from "lucide-react"
import type { Book } from "@shared/domain"

import type { BookAction, BookActions } from "@/lib/book-actions"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import { Kbd } from "@/components/ui/kbd"

const Item = ({
  icon: Icon,
  action,
  variant,
  keys,
  children,
}: {
  icon: LucideIcon
  action: BookAction | null
  variant?: "destructive"
  keys?: string
  children: string
}): ReactElement => (
  <ContextMenuItem
    variant={variant}
    disabled={action === null}
    onClick={() => action?.()}
  >
    <Icon />
    {children}
    {keys && <Kbd keys={keys} className="ml-auto" />}
  </ContextMenuItem>
)

/** The right-click menu of the selected books. What cannot be done now is there and off. What makes no
 * sense for these books is not there. */
export const BookMenu = ({
  books,
  actions,
  children,
}: {
  books: Book[]
  actions: BookActions
  children: ReactNode
}): ReactElement => {
  const has = (isWanted: (state: Book["state"]) => boolean): boolean =>
    books.some(({ state }) => isWanted(state))
  const isInLibrary = has((state) => state !== "onlyOnKindle")

  return (
    <ContextMenu>
      <ContextMenuTrigger className="flex min-h-0 flex-1 flex-col">
        {children}
      </ContextMenuTrigger>
      <ContextMenuContent>
        {isInLibrary && (
          <Item icon={SendIcon} action={actions.send}>
            Send to Kindle
          </Item>
        )}
        {has((state) => state === "otherEdition") && (
          <Item icon={ReplaceIcon} action={actions.replace}>
            Replace the Kindle’s copy…
          </Item>
        )}
        {has((state) => state === "onlyOnKindle") && (
          <Item icon={LibraryBigIcon} action={actions.addToLibrary}>
            Add to Library
          </Item>
        )}
        <Item icon={FolderSearchIcon} action={actions.showInFinder}>
          Show in Finder
        </Item>
        {isInLibrary && (
          <>
            <ContextMenuSeparator />
            <Item
              icon={Trash2Icon}
              variant="destructive"
              action={actions.trash}
              keys="Mod-Backspace"
            >
              Move to Trash…
            </Item>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  )
}
