import type { ReactElement } from "react"
import {
  createColumnHelper,
  createSortedRowModel,
  metaHelper,
  rowSortingFeature,
  sortFn_basic,
  tableFeatures,
  useTable,
  type ReactTable,
} from "@tanstack/react-table"
import type { Book } from "@shared/domain"

import { compareAuthors, compareTitles } from "@/lib/arrange"
import { STARTS_DESCENDING, useSortingAtom } from "@/lib/book-order"
import { progressText } from "@/lib/describe-reading"
import { BookCover } from "@/components/book-cover"
import { BookMarks } from "@/components/book-marks"

/** The selection is not a feature of the table. `selection.ts` holds it, and a second copy here could
 * differ from it. */
const features = tableFeatures({
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  columnMeta: metaHelper<{ className?: string; isAtEnd?: boolean }>(),
})

export type BookTableModel = ReactTable<typeof features, Book>

/** A text in Arabic or Hebrew is cut at its own end. */
const CutText = ({
  text,
  hasTooltip = false,
}: {
  text: string | undefined
  hasTooltip?: boolean
}): ReactElement => (
  <span
    dir="auto"
    title={hasTooltip ? text : undefined}
    className="block truncate text-left"
  >
    {text}
  </span>
)

const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: "medium" })

const column = createColumnHelper<typeof features, Book>()

/** A column of a table cannot take an `fr`, so the widths that give way are calculated. 15.5rem and 24rem
 * are the fixed columns that show at that width, and 1rem of padding for each other one. Change a fixed
 * width, and change these too. */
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
    cell: ({ getValue }) => <CutText text={getValue()} hasTooltip />,
    sortFn: (a, b) => compareTitles(a.original, b.original),
    sortDescFirst: STARTS_DESCENDING.title,
    meta: { className: "font-medium text-foreground" },
  }),
  column.accessor(({ details }) => details.authors.join(", ") || undefined, {
    id: "author",
    header: "Author",
    cell: ({ getValue }) => <CutText text={getValue()} />,
    sortFn: (a, b) => compareAuthors(a.original, b.original),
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
      cell: ({ getValue }) => <CutText text={getValue()} />,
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
    sortFn: sortFn_basic,
    sortDescFirst: STARTS_DESCENDING.added,
    meta: { className: "hidden w-30 @2xl:table-cell", isAtEnd: true },
  }),
  column.accessor(({ reading }) => reading?.lastReadAt ?? undefined, {
    id: "read",
    header: "Read",
    cell: ({ row: { original } }) =>
      original.reading && progressText(original.reading),
    sortFn: sortFn_basic,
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
  return useTable({
    features,
    columns,
    data: books,
    atoms: { sorting },
    getRowId: ({ id }) => String(id),
    enableMultiSort: false,
    enableSortingRemoval: false,
  })
}
