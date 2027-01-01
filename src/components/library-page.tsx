import { useEffect, useRef, type ReactElement } from "react"
import { BookPlusIcon, SearchXIcon } from "lucide-react"
import type { Activity, Shelf } from "@shared/domain"

import { searchBooks, sortBooks, SORTS } from "@/lib/arrange"
import { useBookActions } from "@/lib/book-actions"
import { useFreshBooks } from "@/lib/fresh-books"
import { useSelection } from "@/lib/selection"
import { useActivity } from "@/lib/shelf"
import { useShortcut } from "@/lib/shortcuts"
import { useStoredChoice } from "@/lib/stored-choice"
import { BlankPage } from "@/components/blank-page"
import { BookList, VIEWS } from "@/components/book-list"
import { ConfirmDialog } from "@/components/confirm-dialog"
import {
  progressOf,
  StatusBar,
  type StateFilter,
} from "@/components/status-bar"
import { SyncButton } from "@/components/sync-button"
import { Toolbar } from "@/components/toolbar"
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

/** Which books the page shows. */
export type Search = { query: string; state: StateFilter | null }

export const EVERY_BOOK: Search = { query: "", state: null }

/** The Library: its books, with the tools over them and the counts under them. */
export const LibraryPage = ({
  shelf: { books, kindle },
  search,
  onSearch,
  onAdd,
  onOpenSettings,
}: {
  shelf: Shelf
  search: Search
  onSearch: (search: Search) => void
  onAdd: () => void
  onOpenSettings: () => void
}): ReactElement => {
  const [sort, setSort] = useStoredChoice("sort", SORTS, "author")
  const [view, setView] = useStoredChoice("view", VIEWS, "grid")
  const searchField = useRef<HTMLInputElement>(null)
  const activity = useActivity()

  // The last book of a filter can leave it, as in a Sync, and then there is no button to turn it off.
  const { query } = search
  const filter = books.some(({ state }) => state === search.state)
    ? search.state
    : null
  useEffect(() => {
    if (search.state && !filter) onSearch({ query, state: null })
  }, [search.state, filter])
  const filtered = filter
    ? books.filter(({ state }) => state === filter)
    : books
  const shown = sortBooks(searchBooks(filtered, query), sort)
  const selection = useSelection(shown)
  const { actions, question, isAsking, closeQuestion } = useBookActions(
    selection,
    kindle.isConnected,
  )
  const { freshIds, settle } = useFreshBooks(books)

  useShortcut("search", () => {
    searchField.current?.focus()
    searchField.current?.select()
  })
  useShortcut("showGrid", () => setView("grid"))
  useShortcut("showList", () => setView("list"))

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
        arrangement={`${sort} ${filter} ${query}`}
        selection={selection}
        freshIds={freshIds}
        onSettled={settle}
        actions={actions}
      />
    )
  }

  return (
    <>
      <Toolbar
        tools={{
          query,
          onSearch: (next) => onSearch({ query: next, state: filter }),
          searchRef: searchField,
          sort,
          onSort: setSort,
          view,
          onView: setView,
          onAdd,
          syncButton: (
            <SyncButton books={books} kindle={kindle} activity={activity} />
          ),
        }}
        onOpenSettings={onOpenSettings}
      />
      <main className="flex min-h-0 flex-1 flex-col">{renderBooks()}</main>
      <StatusBar
        books={books}
        shown={shown.length}
        selected={selection.books.length}
        filter={filter}
        onFilter={(state) => onSearch({ query, state })}
        kindle={kindle}
        activity={activity}
      />
      <ConfirmDialog
        isOpen={isAsking}
        question={question}
        onClose={closeQuestion}
      />
    </>
  )
}
