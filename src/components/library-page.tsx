import { useImperativeHandle, useRef, type ReactElement } from "react"
import { flushSync } from "react-dom"
import { BookPlusIcon, SearchXIcon } from "lucide-react"
import type { Activity, Shelf } from "@shared/domain"

import { labelOf, progressOf } from "@/lib/activity"
import { searchBooks, sortBooks, SORTS } from "@/lib/arrange"
import { useBookActions } from "@/lib/book-actions"
import { commandsFor } from "@/lib/book-commands"
import type { Editor } from "@/lib/editor"
import type { Filter } from "@/lib/filters"
import { useFreshBooks } from "@/lib/fresh-books"
import { useLookUp } from "@/lib/look-up"
import { useSelection } from "@/lib/selection"
import { useActivity } from "@/lib/shelf"
import { useShortcut } from "@/lib/shortcuts"
import { useStoredChoice } from "@/lib/stored-choice"
import { BlankPage } from "@/components/blank-page"
import { BookList, VIEWS } from "@/components/book-list"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { DetailsPanel } from "@/components/details/details-panel"
import { LookUpDialog } from "@/components/details/look-up-dialog"
import { StatusBar } from "@/components/status-bar"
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
      title={`${labelOf(activity)}…`}
      description={progressOf(activity)}
    />
  ) : (
    <BlankPage
      icon={BookPlusIcon}
      title="Drop your books here"
      description="Books, or a whole folder of them. The app keeps a copy of each in your Library."
    >
      <Button variant="outline" className="mt-2" onClick={onAdd}>
        Choose books…
      </Button>
    </BlankPage>
  )

/** Which books the page shows. */
export type Search = { query: string; filter: Filter | null }

export const EVERY_BOOK: Search = { query: "", filter: null }

/** The Library: its books, with the tools over them and the counts under them. */
export const LibraryPage = ({
  shelf,
  search,
  onSearch,
  editor,
  onAdd,
  onOpenSettings,
}: {
  shelf: Shelf
  search: Search
  onSearch: (search: Search) => void
  editor: Editor
  onAdd: () => void
  onOpenSettings: () => void
}): ReactElement => {
  const { books, kindle } = shelf
  const [sort, setSort] = useStoredChoice("sort", SORTS, "author")
  const [view, setView] = useStoredChoice("view", VIEWS, "grid")
  const searchField = useRef<HTMLInputElement>(null)
  const activity = useActivity()

  const { query, filter } = search
  const shown = sortBooks(
    searchBooks(filter ? books.filter(filter.accepts) : books, query),
    sort,
  )
  const selection = useSelection(shown)
  useImperativeHandle(editor.showBook, () => (id) => {
    flushSync(() => {
      if (!shown.some((book) => book.id === id)) onSearch(EVERY_BOOK)
      selection.select(id)
    })
    editor.open()
    void document
      .querySelector(`[data-book="${id}"]`)
      ?.scrollIntoView({ block: "nearest" })
  })
  const lookUp = useLookUp(selection.books)
  const { actions, question, isAsking, closeQuestion } = useBookActions(
    selection,
    shelf,
    editor,
    lookUp.open,
  )
  const commands = commandsFor(selection.books, actions, shelf.hasCalibre)
  const togglePanel = editor.isOpen ? editor.close : editor.open
  const { freshIds, settle } = useFreshBooks(books)

  useShortcut("search", () => {
    searchField.current?.focus()
    searchField.current?.select()
  })
  useShortcut("showGrid", () => setView("grid"))
  useShortcut("showList", () => setView("list"))
  useShortcut("editDetails", togglePanel)

  const renderBooks = (): ReactElement => {
    if (books.length === 0)
      return <EmptyLibrary activity={activity} onAdd={onAdd} />
    if (shown.length === 0)
      return (
        <BlankPage
          icon={SearchXIcon}
          title={`Nothing found for “${query.trim()}”`}
        >
          {/* The book can be there, and only the filter hides it. */}
          {filter && (
            <Button
              variant="outline"
              className="mt-2"
              onClick={() => onSearch({ query, filter: null })}
            >
              Search every book
            </Button>
          )}
        </BlankPage>
      )
    return (
      <BookList
        books={shown}
        view={view}
        arrangement={`${sort} ${filter?.label} ${query}`}
        selection={selection}
        freshIds={freshIds}
        onSettled={settle}
        commands={commands}
        isBesidePanel={editor.isOpen}
        onOpen={editor.open}
        onTrash={actions.trash}
      />
    )
  }

  return (
    <>
      <Toolbar
        tools={{
          query,
          onSearch: (next) => onSearch({ query: next, filter }),
          searchRef: searchField,
          sort,
          onSort: setSort,
          view,
          onView: setView,
          onAdd,
          isPanelOpen: editor.isOpen,
          onTogglePanel: togglePanel,
          syncButton: (
            <SyncButton
              books={books}
              kindle={kindle}
              activity={activity}
              saveDetails={editor.saveChanges}
            />
          ),
        }}
        onOpenSettings={onOpenSettings}
      />
      <div className="flex min-h-0 flex-1">
        <main className="flex min-w-0 flex-1 flex-col">{renderBooks()}</main>
        {editor.isOpen && (
          <DetailsPanel
            books={selection.books}
            commands={commands}
            editor={editor}
          />
        )}
      </div>
      <StatusBar
        books={books}
        shown={shown.length}
        selected={selection.books.length}
        filter={filter}
        onFilter={(next) => onSearch({ query, filter: next })}
        kindle={kindle}
        activity={activity}
      />
      <ConfirmDialog
        isOpen={isAsking}
        question={question}
        onClose={closeQuestion}
      />
      <LookUpDialog
        book={lookUp.book}
        isOpen={lookUp.isOpen}
        onTake={(values, cover) => {
          editor.form.current?.fill(values)
          if (cover) editor.form.current?.takePicture(cover)
          // So that the keys of Save and Revert work.
          editor.form.current?.focus()
        }}
        onClose={lookUp.close}
      />
    </>
  )
}
