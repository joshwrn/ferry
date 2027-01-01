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

export type BookCommand = {
  icon: LucideIcon
  label: string
  /** Null is what cannot be done now. */
  run: BookAction | null
  keys?: string
  isDestructive?: boolean
}

/** What the menu and the panel offer for these books, with the same words. What makes no sense for them
 * is not in it. */
export const commandsFor = (
  books: Book[],
  actions: BookActions,
): BookCommand[] => {
  const isInLibrary = books.some(({ state }) => state !== "onlyOnKindle")
  const send: BookCommand = {
    icon: SendIcon,
    label: "Send to Kindle",
    run: actions.send,
  }
  const replace: BookCommand = {
    icon: ReplaceIcon,
    label: "Replace the Kindle’s copy…",
    run: actions.replace,
  }
  const addToLibrary: BookCommand = {
    icon: LibraryBigIcon,
    label: "Add to Library",
    run: actions.addToLibrary,
  }
  const showInFinder: BookCommand = {
    icon: FolderSearchIcon,
    label: "Show in Finder",
    run: actions.showInFinder,
  }
  const trash: BookCommand = {
    icon: Trash2Icon,
    label: "Move to Trash…",
    run: actions.trash,
    keys: "Mod-Backspace",
    isDestructive: true,
  }
  return [
    ...(isInLibrary ? [send] : []),
    ...(books.some(({ state }) => state === "otherEdition") ? [replace] : []),
    ...(books.some(({ state }) => state === "onlyOnKindle")
      ? [addToLibrary]
      : []),
    showInFinder,
    ...(isInLibrary ? [trash] : []),
  ]
}
