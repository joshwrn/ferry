import type {
  ComponentProps,
  KeyboardEventHandler,
  ReactElement,
  ReactNode,
} from "react"
import { ChevronDownIcon, ChevronUpIcon } from "lucide-react"
import type { Book } from "@shared/domain"

import { cn } from "@/lib/utils"
import type { BookTableModel } from "@/components/book-columns"

const CELL = "pl-4 first:pl-3 last:pr-3"

const ARIA_SORT = { asc: "ascending", desc: "descending" } as const

/** The title of a column, which sorts by it. */
const SortButton = ({
  direction,
  isAtEnd,
  onSort,
  children,
}: {
  direction: "asc" | "desc" | false
  isAtEnd: boolean
  onSort: () => void
  children: ReactNode
}): ReactElement => {
  const Icon = direction === "desc" ? ChevronDownIcon : ChevronUpIcon
  return (
    <button
      type="button"
      onClick={onSort}
      className={cn(
        // Room around the word for the click and the focus ring, which moves nothing.
        "-mx-1.5 -my-1 inline-flex h-6 items-center gap-0.5 rounded-sm px-1.5 align-top hover:text-foreground",
        // Before the word, so that the word stays over the end of its column.
        isAtEnd && "flex-row-reverse",
        direction && "text-foreground",
      )}
    >
      {children}
      {direction && <Icon aria-hidden="true" className="size-3" />}
    </button>
  )
}

/** The books as a table. It is a grid to a screen reader, because its rows can be selected. */
export const BookTable = ({
  table,
  propsOf,
  onKeyDown,
}: {
  table: BookTableModel
  /** What the row of a book shares with its cover in the other view. */
  propsOf: (book: Book) => ComponentProps<"tr">
  onKeyDown: KeyboardEventHandler<HTMLElement>
}): ReactElement => (
  <table
    role="grid"
    aria-label="Books"
    aria-multiselectable="true"
    className="w-full table-fixed border-separate border-spacing-0 text-sm text-muted-foreground"
  >
    <thead>
      {table.getHeaderGroups().map((group) => (
        <tr key={group.id}>
          {group.headers.map((header) => {
            const { column } = header
            const { className, isAtEnd = false } = column.columnDef.meta ?? {}
            const direction = column.getIsSorted()
            return (
              <th
                key={header.id}
                scope="col"
                aria-sort={direction ? ARIA_SORT[direction] : undefined}
                className={cn(
                  CELL,
                  "pb-2 text-left align-top text-xs",
                  className,
                  "font-normal text-muted-foreground",
                  isAtEnd && "text-right",
                )}
              >
                {column.getCanSort() ? (
                  <SortButton
                    direction={direction}
                    isAtEnd={isAtEnd}
                    onSort={() => column.toggleSorting()}
                  >
                    <table.FlexRender header={header} />
                  </SortButton>
                ) : (
                  <table.FlexRender header={header} />
                )}
              </th>
            )
          })}
        </tr>
      ))}
    </thead>
    <tbody onKeyDown={onKeyDown}>
      {table.getRowModel().rows.map((row) => {
        const { className: rowClassName, ...props } = propsOf(row.original)
        return (
          <tr
            key={row.id}
            data-book={row.id}
            {...props}
            className={cn(
              // With less room, going back to the first row would leave the titles over it out of sight.
              "group/row rounded-lg first:scroll-mt-12",
              rowClassName,
            )}
          >
            {row.getAllCells().map((cell) => {
              const { className, isAtEnd } = cell.column.columnDef.meta ?? {}
              return (
                <td
                  key={cell.id}
                  className={cn(
                    CELL,
                    // A row of a table does not round its own fill.
                    "truncate py-1.5 first:rounded-l-lg last:rounded-r-lg",
                    "group-hover/row:bg-foreground/5 group-aria-selected/row:bg-foreground/10",
                    className,
                    isAtEnd && "text-right tabular-nums",
                  )}
                >
                  <table.FlexRender cell={cell} />
                </td>
              )
            })}
          </tr>
        )
      })}
    </tbody>
  </table>
)
