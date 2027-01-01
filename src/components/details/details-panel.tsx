import type { ReactElement } from "react"
import type { Book } from "@shared/domain"

import type { BookCommand } from "@/lib/book-commands"
import { countBooks } from "@/lib/count-books"
import { describeReading } from "@/lib/describe-reading"
import type { Editor } from "@/lib/editor"
import { cn } from "@/lib/utils"
import { BookCover } from "@/components/book-cover"
import { KINDLE_TEXTS } from "@/components/book-marks"
import { CommandButtons } from "@/components/details/command-buttons"
import { DetailsForm } from "@/components/details/details-form"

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

/** The details of the selected book, beside the others. */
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
      <DetailsForm key={book.id} book={book} editor={editor}>
        <div className="flex flex-col items-center gap-1.5 text-center text-xs text-balance text-muted-foreground">
          <p>{KINDLE_TEXTS[book.state]}</p>
          {book.reading &&
            describeReading(book.reading).map((line) => (
              <p key={line}>{line}</p>
            ))}
          {book.hasKoreaderDetails && (
            <p>KOReader shows the cover or details that you chose there.</p>
          )}
          <CommandButtons commands={commands} />
        </div>
      </DetailsForm>
    )
  }

  return (
    <aside
      ref={editor.panel}
      aria-label="Details"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || event.defaultPrevented) return
        event.preventDefault()
        editor.close()
      }}
      className="flex w-80 shrink-0 animate-in flex-col border-l border-border/60 duration-200 fade-in slide-in-from-right-4"
    >
      {renderContent()}
    </aside>
  )
}
