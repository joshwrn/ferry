import type { ReactElement } from "react"
import type { Book } from "@shared/domain"

import { BookCover } from "@/components/book-cover"

/** The cover of the book as soft light behind the top of the panel, and behind the toolbar above it. */
export const CoverGlow = ({
  book,
  newCover,
}: {
  book: Book
  newCover: string
}): ReactElement => (
  <div aria-hidden="true" className="cover-glow">
    <BookCover
      book={book}
      newCover={newCover}
      // The large one has the title on a cover that the app makes up.
      isSmall
      className="aspect-auto size-full rounded-none bg-transparent shadow-none ring-0"
    />
  </div>
)
