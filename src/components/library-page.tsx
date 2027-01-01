import { useRef, useState, type ReactElement } from "react"
import { BookPlusIcon, SearchXIcon } from "lucide-react"
import type { Activity, Book } from "@shared/domain"

import { searchBooks, sortBooks, SORTS } from "@/lib/arrange"
import { useFreshBooks } from "@/lib/fresh-books"
import { useSelection } from "@/lib/selection"
import { useActivity } from "@/lib/shelf"
import { useShortcut } from "@/lib/shortcuts"
import { useStoredChoice } from "@/lib/stored-choice"
import { BlankPage } from "@/components/blank-page"
import { BookList, VIEWS } from "@/components/book-list"
import { progressOf, StatusBar } from "@/components/status-bar"
import { Toolbar } from "@/components/toolbar"
import { TrashDialog } from "@/components/trash-dialog"
import { Button } from "@/components/ui/button"

const EmptyLibrary = ({
  activity,
  onAdd,
}: {
  activity: Activity | null
  onAdd: () => void
}): ReactElement =>
  activity ? (
    <BlankPage
      icon={BookPlusIcon}
      title={`${activity.label}…`}
      description={progressOf(activity)}
    />
  ) : (
    <BlankPage
      icon={BookPlusIcon}
      title="Drop your books here"
      description="EPUBs, or a whole folder of them. The app keeps a copy of each in your Library."
    >
      <Button variant="outline" className="mt-2" onClick={onAdd}>
        Choose books…
      </Button>
    </BlankPage>
  )

/** The Library: its books, with the tools over them and the counts under them. */
export const LibraryPage = ({
  books,
  query,
  onSearch,
  onAdd,
  onOpenSettings,
}: {
  books: Book[]
  query: string
  onSearch: (query: string) => void
  onAdd: () => void
  onOpenSettings: () => void
}): ReactElement => {
  const [sort, setSort] = useStoredChoice("sort", SORTS, "author")
  const [view, setView] = useStoredChoice("view", VIEWS, "grid")
  const [trashing, setTrashing] = useState<Book[]>([])
  const [isTrashOpen, setTrashOpen] = useState(false)
  const searchField = useRef<HTMLInputElement>(null)
  const activity = useActivity()

  const shown = sortBooks(searchBooks(books, query), sort)
  const selection = useSelection(shown)
  const { freshIds, settle } = useFreshBooks(books)

  useShortcut("search", () => {
    searchField.current?.focus()
    searchField.current?.select()
  })
  useShortcut("showGrid", () => setView("grid"))
  useShortcut("showList", () => setView("list"))

  const askToTrash = (): void => {
    setTrashing(selection.books)
    setTrashOpen(true)
  }

  const renderBooks = (): ReactElement => {
    if (books.length === 0)
      return <EmptyLibrary activity={activity} onAdd={onAdd} />
    if (shown.length === 0)
      return (
        <BlankPage
          icon={SearchXIcon}
          title={`Nothing found for “${query.trim()}”`}
        />
      )
    return (
      <BookList
        books={shown}
        view={view}
        arrangement={`${sort} ${query}`}
        selection={selection}
        freshIds={freshIds}
        onSettled={settle}
        onTrash={askToTrash}
      />
    )
  }

  return (
    <>
      <Toolbar
        tools={{
          query,
          onSearch,
          searchRef: searchField,
          sort,
          onSort: setSort,
          view,
          onView: setView,
          onAdd,
        }}
        onOpenSettings={onOpenSettings}
      />
      <main className="flex min-h-0 flex-1 flex-col">{renderBooks()}</main>
      <StatusBar
        total={books.length}
        shown={shown.length}
        selected={selection.books.length}
        activity={activity}
      />
      <TrashDialog
        isOpen={isTrashOpen}
        books={trashing}
        onTrash={selection.moveOff}
        onClose={() => setTrashOpen(false)}
      />
    </>
  )
}
