import {
  useEffect,
  useLayoutEffect,
  useRef,
  type CSSProperties,
  type MouseEvent,
  type ReactElement,
} from "react"
import type { Book } from "@shared/domain"

import type { BookCommand } from "@/lib/book-commands"
import {
  describeStatus,
  describeTimes,
  progressText,
} from "@/lib/describe-reading"
import type { Selection } from "@/lib/selection"
import { pressShelfKey } from "@/lib/shelf-keys"
import { useLiveRef } from "@/lib/use-live-ref"
import { cn } from "@/lib/utils"
import { BookCover } from "@/components/book-cover"
import { BookMarks, marksOf } from "@/components/book-marks"
import { BookMenu } from "@/components/book-menu"

export const VIEWS = ["grid", "list"] as const

export type View = (typeof VIEWS)[number]

const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" })

const seriesOf = ({ details }: Book): string =>
  details.series ? `${details.series.name} ${details.series.number}` : ""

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

/** The columns of the list. When the list is narrow the series and the date give way, and then the
 * author. */
const LIST_COLUMNS =
  "grid grid-cols-[2rem_minmax(0,1fr)_4.75rem_3.25rem] items-center gap-x-4 px-3 @md:grid-cols-[2rem_minmax(0,3fr)_minmax(0,2fr)_4.75rem_3.25rem] @2xl:grid-cols-[2rem_minmax(0,3fr)_minmax(0,2fr)_minmax(0,2fr)_6.5rem_4.75rem_3.25rem]"

const ListBook = ({ book }: { book: Book }): ReactElement => (
  <>
    <BookCover book={book} isSmall />
    <span
      dir="auto"
      title={book.name}
      className="truncate text-left font-medium"
    >
      {book.name}
    </span>
    <span className="hidden truncate text-muted-foreground @md:block">
      {book.details.authors.join(", ")}
    </span>
    <span className="hidden truncate text-muted-foreground @2xl:block">
      {seriesOf(book)}
    </span>
    <span className="hidden text-right text-muted-foreground tabular-nums @2xl:block">
      {DATE.format(book.addedAt)}
    </span>
    <span className="text-right text-muted-foreground tabular-nums">
      {book.reading && progressText(book.reading)}
    </span>
    <BookMarks book={book} className="justify-end" />
  </>
)

const ListHeader = (): ReactElement => (
  <div
    aria-hidden="true"
    className={cn(LIST_COLUMNS, "pb-2 text-xs text-muted-foreground")}
  >
    <span />
    <span>Title</span>
    <span className="hidden @md:block">Author</span>
    <span className="hidden @2xl:block">Series</span>
    <span className="hidden text-right @2xl:block">Added</span>
    <span className="text-right">Read</span>
    <span />
  </div>
)

/** The last of many new books should not have to wait for all the others. */
const MAX_STAGGER = 12

const arrivalStyle = (arrival: number): CSSProperties => ({
  "--stagger": `${Math.min(arrival, MAX_STAGGER) * 40}ms`,
})

/** One book, which a click selects. */
const BookOption = ({
  book,
  view,
  isSelected,
  isTabStop,
  arrival,
  onPress,
  onOpen,
  onSettled,
}: {
  book: Book
  view: View
  isSelected: boolean
  isTabStop: boolean
  /** Its place among the books that have just come in, or null for one that was here. */
  arrival: number | null
  onPress: (event: MouseEvent) => void
  onOpen: () => void
  onSettled: () => void
}): ReactElement => {
  const isNew = arrival !== null
  const row = cn(
    LIST_COLUMNS,
    "rounded-lg py-1.5 text-sm",
    isSelected ? "bg-foreground/10" : "hover:bg-foreground/5",
  )

  return (
    <div
      role="option"
      aria-selected={isSelected}
      // A screen reader does not go inside an option, so the marks and the reading are said here.
      aria-label={[
        book.name,
        ...book.details.authors,
        ...marksOf(book).map(({ label }) => label),
        book.reading && describeStatus(book.reading),
        book.reading && describeTimes(book.reading),
      ]
        .filter(Boolean)
        .join(", ")}
      tabIndex={isTabStop ? 0 : -1}
      data-book={book.id}
      onClick={onPress}
      onDoubleClick={onOpen}
      onAnimationEnd={isNew ? onSettled : undefined}
      style={isNew ? arrivalStyle(arrival) : undefined}
      className={cn(
        // Room for the focus ring, and for the fade at the top.
        "scroll-mt-4 scroll-mb-3",
        view === "grid"
          ? "flex flex-col gap-2.5 rounded-md outline-offset-4"
          : row,
        isNew && "animate-materialize",
      )}
    >
      {view === "grid" ? (
        <GridBook book={book} isSelected={isSelected} />
      ) : (
        <ListBook book={book} />
      )}
    </div>
  )
}

/** The books, as covers or as a list. */
export const BookList = ({
  books,
  view,
  arrangement,
  selection,
  freshIds,
  onSettled,
  commands,
  isBesidePanel,
  onOpen,
  onTrash,
}: {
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
  /** Opens the details of the selected book. */
  onOpen: () => void
  onTrash: (() => void) | null
}): ReactElement => {
  const scroller = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLDivElement>(null)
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
    const book = list.current?.querySelector(`[data-book="${id}"]`)
    // Chromium answers with a promise, and an effect must not return one.
    void book?.scrollIntoView({ block: "nearest" })
  }

  // An edit in the panel can give the selected book another place.
  const place = isBesidePanel
    ? books.findIndex(({ id }) => id === selection.current)
    : null
  const lastCurrent = useRef(selection.current)
  useLayoutEffect(() => {
    // Not for a book that was selected just now. The first click of a double click would move the books,
    // and the second would hit another one.
    if (lastCurrent.current === selection.current)
      scrollToBook(selection.current)
    lastCurrent.current = selection.current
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

  return (
    <BookMenu commands={commands}>
      <div
        ref={scroller}
        className="fade-top @container min-h-0 flex-1 overflow-y-auto px-6 pt-2 pb-8"
        onClick={({ target, currentTarget }) => {
          if (target === currentTarget || target === list.current)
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
        {view === "list" && <ListHeader />}
        <div
          ref={list}
          role="listbox"
          aria-label="Books"
          aria-multiselectable="true"
          onKeyDown={(event) =>
            pressShelfKey(event, books, selection, { onOpen, onTrash })
          }
          className={cn(
            "grid",
            view === "grid"
              ? "grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-x-6 gap-y-7"
              : "grid-cols-1",
          )}
        >
          {books.map((book) => (
            <BookOption
              key={book.id}
              book={book}
              view={view}
              isSelected={selection.has(book.id)}
              isTabStop={book.id === tabStop}
              arrival={arrivals.get(book.id) ?? null}
              onPress={(event) => selection.press(book.id, event)}
              onOpen={onOpen}
              onSettled={() => onSettled(book.id)}
            />
          ))}
        </div>
      </div>
    </BookMenu>
  )
}
