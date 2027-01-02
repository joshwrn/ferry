import type { ComponentType } from "react"
import {
  BookOpenIcon,
  FolderSearchIcon,
  LibraryBigIcon,
  ReplaceIcon,
  SendIcon,
  TextSearchIcon,
  Trash2Icon,
} from "lucide-react"
import type { Book } from "@shared/domain"

import type { BookAction, BookActions } from "@/lib/book-actions"
import { GoodreadsIcon } from "@/components/goodreads-icon"

export type BookCommand = {
  icon: ComponentType
  label: string
  /** The label in one or two words, for below an icon. */
  word: string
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
  hasCalibre: boolean,
): BookCommand[] => {
  const isInLibrary = books.some(({ state }) => state !== "onlyOnKindle")
  const send: BookCommand = {
    icon: SendIcon,
    word: "Send",
    label: "Send to Kindle",
    run: actions.send,
  }
  const replace: BookCommand = {
    icon: ReplaceIcon,
    word: "Replace",
    label: "Replace the Kindle’s copy",
    run: actions.replace,
  }
  const [lookUpLabel, lookUp] =
    books.length > 1
      ? ["Fill in missing details", actions.fillIn]
      : ["Look up details", actions.lookUp]
  const search: BookCommand = {
    icon: TextSearchIcon,
    word: "Look up",
    label: hasCalibre ? lookUpLabel : "Looking up details needs calibre",
    run: lookUp,
  }
  const addToLibrary: BookCommand = {
    icon: LibraryBigIcon,
    word: "Add",
    label: "Add to Library",
    run: actions.addToLibrary,
  }
  const openInDefaultApp: BookCommand = {
    icon: BookOpenIcon,
    word: "Open",
    label: "Open in default app",
    run: actions.openInDefaultApp,
  }
  const showInFinder: BookCommand = {
    icon: FolderSearchIcon,
    word: "Finder",
    label: "Show in Finder",
    run: actions.showInFinder,
  }
  const findOnGoodreads: BookCommand = {
    icon: GoodreadsIcon,
    word: "Goodreads",
    label: "Find on Goodreads",
    run: actions.findOnGoodreads,
  }
  const trash: BookCommand = {
    icon: Trash2Icon,
    word: "Trash",
    label: "Move to Trash",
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
    ...(isInLibrary ? [search] : []),
    openInDefaultApp,
    showInFinder,
    findOnGoodreads,
    ...(isInLibrary ? [trash] : []),
  ]
}
