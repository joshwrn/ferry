import { useState, type ReactElement } from "react"

import { useAddBooks } from "@/lib/add-books"
import { useEditor } from "@/lib/editor"
import { useShelf } from "@/lib/shelf"
import { useShortcut } from "@/lib/shortcuts"
import { useAppliedTheme } from "@/lib/theme"
import { DropZone } from "@/components/drop-zone"
import { FirstRun } from "@/components/first-run"
import { EVERY_BOOK, LibraryPage } from "@/components/library-page"
import { MissingLibrary } from "@/components/missing-library"
import { SettingsDialog } from "@/components/settings/settings-dialog"
import { ShelfSkeleton } from "@/components/shelf-skeleton"
import { Toolbar } from "@/components/toolbar"

export const App = (): ReactElement => {
  const [isSettingsOpen, setSettingsOpen] = useState(false)
  const shelf = useShelf().data
  const [search, setSearch] = useState(EVERY_BOOK)
  // The last book of a filter can leave it, as in a Sync, and then there is no button to turn it off.
  const isFilterEmpty =
    search.state !== null &&
    shelf?.books.every(({ state }) => state !== search.state)
  if (isFilterEmpty) setSearch({ ...search, state: null })
  // The new books say that they are in, so no search may hide them.
  const addBooks = useAddBooks({ onAdded: () => setSearch(EVERY_BOOK) })
  // Here, so that an edit outlives a Library that goes away.
  const editor = useEditor(shelf)
  useAppliedTheme()

  const openSettings = (): void => setSettingsOpen(true)
  const chooseBooks = (): void =>
    addBooks.mutate(() => window.api.chooseBooks())
  const hasLibrary =
    shelf !== undefined &&
    shelf.libraryFolder !== null &&
    shelf.libraryProblem === null
  useShortcut("openSettings", openSettings)
  useShortcut("addBooks", hasLibrary ? chooseBooks : null)

  const renderPage = (): ReactElement | null => {
    if (!shelf) return <ShelfSkeleton />
    if (!shelf.libraryFolder) return <FirstRun />
    if (!shelf.libraryProblem) return null
    return (
      <MissingLibrary
        folder={shelf.libraryFolder}
        problem={shelf.libraryProblem}
      />
    )
  }

  return (
    <DropZone
      isEnabled={hasLibrary}
      onDrop={(files) => addBooks.mutate(() => window.api.addDropped(files))}
    >
      {hasLibrary ? (
        <LibraryPage
          shelf={shelf}
          search={search}
          onSearch={setSearch}
          editor={editor}
          onAdd={chooseBooks}
          onOpenSettings={openSettings}
        />
      ) : (
        <>
          <Toolbar tools={null} onOpenSettings={openSettings} />
          <main className="flex min-h-0 flex-1 flex-col">{renderPage()}</main>
        </>
      )}
      <SettingsDialog isOpen={isSettingsOpen} onOpenChange={setSettingsOpen} />
    </DropZone>
  )
}
