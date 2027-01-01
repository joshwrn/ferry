import { useState, type ReactElement } from "react"
import type { Book } from "@shared/domain"

import type { BookCommand } from "@/lib/book-commands"
import { countBooks } from "@/lib/count-books"
import type { Editor } from "@/lib/editor"
import { usePanelWidth } from "@/lib/panel-width"
import { useSlideOut } from "@/lib/use-slide-out"
import { cn } from "@/lib/utils"
import { BookCover } from "@/components/book-cover"
import { BookSummary } from "@/components/details/book-summary"
import { CommandButtons } from "@/components/details/command-buttons"
import { DetailsForm } from "@/components/details/details-form"
import { ResizeHandle } from "@/components/details/resize-handle"

/** How the covers of a few books lie on each other, the first on top. */
const PILE = ["z-2", "z-1 translate-x-5 rotate-6", "-translate-x-5 -rotate-6"]

const SeveralBooks = ({
  books,
  commands,
}: {
  books: Book[]
  commands: BookCommand[]
}): ReactElement => (
  <div className="flex flex-1 flex-col items-center justify-center gap-5 p-5">
    <div className="grid w-28 *:col-start-1 *:row-start-1">
      {books.slice(0, PILE.length).map((book, index) => (
        <BookCover
          key={book.id}
          book={book}
          className={cn("shadow-md", PILE[index])}
        />
      ))}
    </div>
    <p className="text-sm font-medium">{countBooks(books.length)}</p>
    <CommandButtons commands={commands} />
  </div>
)

const UnreadableBook = ({
  book,
  commands,
}: {
  book: Book
  commands: BookCommand[]
}): ReactElement => (
  <div className="flex flex-1 flex-col items-center justify-center gap-4 p-5 text-center">
    <BookCover book={book} className="w-28" />
    <p className="text-sm font-medium wrap-anywhere">{book.name}</p>
    <p className="text-sm text-pretty text-muted-foreground">{book.problem}</p>
    <CommandButtons commands={commands} />
  </div>
)

/** The details of the selected book, which slide in and out at the right of the others. */
export const DetailsPanel = ({
  books,
  commands,
  editor,
}: {
  /** The selected books. */
  books: Book[]
  commands: BookCommand[]
  editor: Editor
}): ReactElement => {
  const { width, cssWidth, resize, reset } = usePanelWidth()
  const { isOpen } = editor
  const isThere = useSlideOut(isOpen, editor.panel)
  // A panel that closes has saved its form, so one that turns back halfway needs a new form.
  const [visit, setVisit] = useState({ isOpen, count: 0 })
  if (visit.isOpen !== isOpen)
    setVisit({ isOpen, count: visit.count + Number(isOpen) })
  const renderContent = (): ReactElement => {
    const [book, second] = books
    if (!book)
      return (
        <p className="m-auto p-5 text-sm text-muted-foreground">
          Select a book to see its details.
        </p>
      )
    if (second) return <SeveralBooks books={books} commands={commands} />
    if (book.problem) return <UnreadableBook book={book} commands={commands} />
    return (
      <DetailsForm
        key={`${book.id} ${visit.count}`}
        book={book}
        editor={editor}
      >
        <BookSummary book={book} />
        <CommandButtons commands={commands} />
      </DetailsForm>
    )
  }

  return (
    // It is on the page while the panel is closed too, so that it has a width to slide from.
    <div
      ref={editor.panel}
      inert={!isOpen}
      style={{ "--panel-width": cssWidth }}
      className="slide-panel"
    >
      {isThere && (
        <aside
          aria-label="Details"
          onKeyDown={(event) => {
            if (event.key !== "Escape" || event.defaultPrevented) return
            event.preventDefault()
            editor.close()
          }}
          className="relative flex h-full w-(--panel-width) flex-col border-l border-border/60"
        >
          <ResizeHandle width={width} onResize={resize} onReset={reset} />
          {renderContent()}
        </aside>
      )}
    </div>
  )
}
