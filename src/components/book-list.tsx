import {
  useEffect,
  useLayoutEffect,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type KeyboardEvent,
  type ReactElement,
  type RefObject,
} from "react"
import type { Book } from "@shared/domain"

import type { BookCommand } from "@/lib/book-commands"
import { describeStatus, describeTimes } from "@/lib/describe-reading"
import type { Selection } from "@/lib/selection"
import { pressShelfKey } from "@/lib/shelf-keys"
import { settleBooks } from "@/lib/settle-books"
import { useLiveRef } from "@/lib/use-live-ref"
import { cn } from "@/lib/utils"
import type { BookTableModel } from "@/components/book-columns"
import { BookCover } from "@/components/book-cover"
import { marksOf } from "@/components/book-marks"
import { BookMenu } from "@/components/book-menu"
import { BookTable } from "@/components/book-table"

export const VIEWS = ["grid", "list"] as const

export type View = (typeof VIEWS)[number]

const GridBook = ({
  book,
  isSelected,
}: {
  book: Book
  isSelected: boolean
}): ReactElement => (
  <>
    <BookCover
      book={book}
      hasMarks
      className={cn(
        "outline-offset-3",
        isSelected && "outline-2 outline-foreground/70",
      )}
    />
    <span className="flex flex-col gap-0.5">
      <span
        dir="auto"
        title={book.name}
        className="line-clamp-2 text-left text-sm leading-snug font-medium wrap-anywhere"
      >
        {book.name}
      </span>
      <span className="truncate text-xs text-muted-foreground">
        {book.details.authors.join(", ")}
      </span>
    </span>
  </>
)

/** The last of many new books should not have to wait for all the others. */
const MAX_STAGGER = 12

const arrivalStyle = (arrival: number): CSSProperties => ({
  "--stagger": `${Math.min(arrival, MAX_STAGGER) * 40}ms`,
})

/** A screen reader does not go inside an option, and reads a row by its name. */
const spokenNameOf = (book: Book): string =>
  [
    book.name,
    ...book.details.authors,
    ...marksOf(book).map(({ label }) => label),
    book.reading && describeStatus(book.reading),
    book.reading && describeTimes(book.reading),
  ]
    .filter(Boolean)
    .join(", ")

/** The books, as covers or as a list. */
export const BookList = ({
  table,
  books,
  view,
  arrangement,
  selection,
  freshIds,
  onSettled,
  commands,
  isBesidePanel,
  panel,
  onShow,
  onOpen,
  onEscape,
  onTrash,
}: {
  table: BookTableModel
  /** Those of the table, in its order. */
  books: Book[]
  view: View
  /** Names the search and the order. Another one starts at the top. */
  arrangement: string
  selection: Selection
  /** The books that have just come in, which arrive with a movement. */
  freshIds: ReadonlySet<number>
  onSettled: (id: number) => void
  commands: BookCommand[]
  /** The panel with the details is open, so there are fewer books in a row. */
  isBesidePanel: boolean
  panel: RefObject<HTMLElement | null>
  /** Shows the details of the selected book. */
  onShow: () => void
  /** Shows them, and puts the keyboard there. */
  onOpen: () => void
  /** What Escape does while the details are open. */
  onEscape: () => void
  onTrash: (() => void) | null
}): ReactElement => {
  const scroller = useRef<HTMLDivElement>(null)
  const content = useRef<HTMLDivElement>(null)
  const grid = useRef<HTMLDivElement>(null)
  const arrivals = new Map(
    books
      .filter(({ id }) => freshIds.has(id))
      .map(({ id }, index) => [id, index]),
  )
  // One book takes the focus from Tab, and the arrow keys move it.
  const tabStop = selection.current ?? books[0]?.id
  const [firstNewId] = arrivals.keys()
  const hasNew = firstNewId !== undefined

  const scrollToBook = (id: number | null | undefined): void => {
    const book = scroller.current?.querySelector(`[data-book="${id}"]`)
    // Chromium answers with a promise, and an effect must not return one.
    void book?.scrollIntoView({ block: "nearest" })
    // While the panel slides out, the books are wider than their place, and this scrolls sideways too.
    if (scroller.current) scroller.current.scrollLeft = 0
  }

  // An edit in the panel can give the selected book another place.
  const place = isBesidePanel
    ? books.findIndex(({ id }) => id === selection.current)
    : null
  const lastCurrent = useRef(selection.current)
  const wasBesidePanel = useRef(isBesidePanel)
  useLayoutEffect(() => {
    const isSameBook = lastCurrent.current === selection.current
    lastCurrent.current = selection.current
    const hasPanelMoved = wasBesidePanel.current !== isBesidePanel
    wasBesidePanel.current = isBesidePanel
    if (hasPanelMoved && content.current && panel.current)
      settleBooks({
        content: content.current,
        panel: panel.current,
        isOpening: isBesidePanel,
        selected: content.current.querySelector(
          `[data-book="${selection.current}"]`,
        ),
      })
    // Not for a book that was selected just now, which a click would move under the pointer. But the panel can
    // push that book out of view.
    if (isSameBook || hasPanelMoved) scrollToBook(selection.current)
  }, [selection.current, view, isBesidePanel, place])

  const current = useLiveRef(selection.current)
  useEffect(() => {
    const element = scroller.current
    if (!isBesidePanel || !element) return
    // A wider panel leaves fewer books in a row, and the selected one moves down.
    let width = element.clientWidth
    const observer = new ResizeObserver(() => {
      if (element.clientWidth === width) return
      width = element.clientWidth
      scrollToBook(current.current)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [isBesidePanel, current])

  // After the first one above, which a search would otherwise start.
  useLayoutEffect(() => {
    if (scroller.current) scroller.current.scrollTop = 0
  }, [arrangement])

  // A new book lands where the order puts it, which can be far from what is on the screen.
  useEffect(() => {
    if (hasNew) scrollToBook(firstNewId)
  }, [hasNew])

  const propsOf = (
    book: Book,
  ): ComponentProps<"div"> & ComponentProps<"tr"> => {
    const arrival = arrivals.get(book.id)
    const isNew = arrival !== undefined
    return {
      "aria-selected": selection.has(book.id),
      "aria-label": spokenNameOf(book),
      tabIndex: book.id === tabStop ? 0 : -1,
      onClick: (event) => {
        const isPlain = !event.metaKey && !event.shiftKey
        // The first click of a double click can move the books, and the second would then hit another one.
        if (isPlain && event.detail > 1) return
        selection.press(book.id, event)
        if (isPlain) onShow()
      },
      onAnimationEnd: isNew ? () => onSettled(book.id) : undefined,
      style: isNew ? arrivalStyle(arrival) : undefined,
      className: cn(
        // Room for the focus ring, and for the fade at the top.
        "scroll-mt-4 scroll-mb-3",
        isNew && "animate-materialize",
      ),
    }
  }

  const pressKey = (event: KeyboardEvent<HTMLElement>): void =>
    pressShelfKey(event, books, selection, {
      onOpen,
      onEscape: isBesidePanel ? onEscape : null,
      onTrash,
    })

  return (
    <BookMenu commands={commands}>
      <div
        ref={scroller}
        className="fade-top min-h-0 flex-1 [scrollbar-gutter:stable] overflow-x-hidden overflow-y-auto px-6 pt-2 pb-8"
        // The first click of a double click can move the book away. The second would then hit an empty place,
        // and take the selection and the keyboard from the book.
        onMouseDown={(event) => {
          if (event.detail > 1) event.preventDefault()
        }}
        onClick={({ target, currentTarget, detail }) => {
          if (detail > 1) return
          if (target === currentTarget || target === grid.current)
            selection.clear()
        }}
        onContextMenuCapture={(event) => {
          const target = event.target as Element
          const id = target.closest("[data-book]")?.getAttribute("data-book")
          // There is no menu for the space between books.
          if (id) selection.pressRight(Number(id))
          else event.stopPropagation()
        }}
      >
        <div ref={content} className="@container">
          {view === "list" ? (
            <BookTable table={table} propsOf={propsOf} onKeyDown={pressKey} />
          ) : (
            <div
              ref={grid}
              role="listbox"
              aria-label="Books"
              aria-multiselectable="true"
              onKeyDown={pressKey}
              className="grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-x-6 gap-y-7"
            >
              {books.map((book) => {
                const { className, ...props } = propsOf(book)
                return (
                  <div
                    key={book.id}
                    role="option"
                    data-book={book.id}
                    {...props}
                    className={cn(
                      "flex flex-col gap-2.5 rounded-md outline-offset-4",
                      className,
                    )}
                  >
                    <GridBook book={book} isSelected={selection.has(book.id)} />
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </BookMenu>
  )
}
