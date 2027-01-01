import {
  createColumnHelper,
  createSortedRowModel,
  rowSortingFeature,
  sortFn_basic,
  tableFeatures,
  useTable,
  type ReactTable,
  type Row,
  type SortingState,
} from "@tanstack/react-table"
import type { Book } from "@shared/domain"

import { compareAuthors, compareTitles } from "@/lib/arrange"
import { STARTS_DESCENDING, useSortingAtom } from "@/lib/book-order"
import { progressText } from "@/lib/describe-reading"
import { BookCover } from "@/components/book-cover"
import { BookMarks } from "@/components/book-marks"

type BookRow = Pick<Row<object, Book>, "original">

/** Sorting is all that the table does. The search and the selection are also for the covers, and they
 * are in `arrange.ts` and `selection.ts`. */
const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns: {
    author: (a: BookRow, b: BookRow) => compareAuthors(a.original, b.original),
    title: (a: BookRow, b: BookRow) => compareTitles(a.original, b.original),
    moment: sortFn_basic,
  },
  columnMeta: {} as {
    /** For the title of the column and its cells. */
    className?: string
    isAtEnd?: boolean
  },
})

export type BookTableModel = ReactTable<
  typeof features,
  Book,
  { sorting: SortingState }
>

const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" })

const column = createColumnHelper<typeof features, Book>()

/** When the table is narrow the series and the date give way, and then the author. The title gets three
 * parts of the free width, and the author and the series two each. */
const columns = column.columns([
  column.display({
    id: "cover",
    header: () => <span className="sr-only">Cover</span>,
    cell: ({ row }) => <BookCover book={row.original} isSmall />,
    meta: { className: "w-11" },
  }),
  column.accessor("name", {
    id: "title",
    header: "Title",
    cell: ({ getValue }) => (
      <span dir="auto" title={getValue()} className="block truncate text-left">
        {getValue()}
      </span>
    ),
    sortFn: "title",
    sortDescFirst: STARTS_DESCENDING.title,
    meta: { className: "font-medium text-foreground" },
  }),
  // A book without an author is last in both directions, and so is one that was never read.
  column.accessor(({ details }) => details.authors.join(", ") || undefined, {
    id: "author",
    header: "Author",
    sortFn: "author",
    sortDescFirst: STARTS_DESCENDING.author,
    sortUndefined: "last",
    meta: {
      className:
        "hidden @md:table-cell @md:w-[calc((100cqw-15.5rem)*2/5+1rem)] @2xl:w-[calc((100cqw-24rem)*2/7+1rem)]",
    },
  }),
  column.accessor(
    ({ details: { series } }) =>
      series ? `${series.name} ${series.number}` : "",
    {
      id: "series",
      header: "Series",
      enableSorting: false,
      meta: {
        className:
          "hidden @2xl:table-cell @2xl:w-[calc((100cqw-24rem)*2/7+1rem)]",
      },
    },
  ),
  column.accessor("addedAt", {
    id: "added",
    header: "Added",
    cell: ({ getValue }) => DATE.format(getValue()),
    sortFn: "moment",
    sortDescFirst: STARTS_DESCENDING.added,
    meta: { className: "hidden w-30 @2xl:table-cell", isAtEnd: true },
  }),
  column.accessor(({ reading }) => reading?.lastReadAt ?? undefined, {
    id: "read",
    header: "Read",
    cell: ({ row: { original } }) =>
      original.reading && progressText(original.reading),
    sortFn: "moment",
    sortDescFirst: STARTS_DESCENDING.read,
    sortUndefined: "last",
    meta: { className: "w-23", isAtEnd: true },
  }),
  column.display({
    id: "marks",
    header: () => <span className="sr-only">Kindle</span>,
    cell: ({ row }) => (
      <BookMarks book={row.original} className="justify-end" />
    ),
    meta: { className: "w-20" },
  }),
])

/** Puts the books in order, for the covers too. `books` must be the same array until they change. */
export const useBookTable = (books: Book[]): BookTableModel => {
  const sorting = useSortingAtom()
  return useTable(
    {
      features,
      columns,
      data: books,
      atoms: { sorting },
      getRowId: ({ id }) => String(id),
      enableMultiSort: false,
      enableSortingRemoval: false,
    },
    (state) => ({ sorting: state.sorting }),
  )
}
