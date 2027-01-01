import { act, renderHook } from "@testing-library/react"
import { beforeEach, expect, it } from "vitest"

import { shelve } from "@/lib/arrange"
import { sortingOf, type Sort } from "@/lib/book-order"
import { useBookTable } from "@/components/book-columns"
import { makeBook, makeReading } from "@/test/fake-api"

const BOOKS = [
  makeBook(1, "An Ending", { authors: ["Zoe Abel"] }),
  makeBook(2, "Oz 10", {
    authors: ["Ann Baum"],
    series: { name: "Oz", number: 10 },
  }),
  makeBook(3, "Oz 2", {
    authors: ["Ann Baum"],
    series: { name: "Oz", number: 2 },
  }),
  {
    ...makeBook(4, "Éclair", { authors: ["Bea Baum"] }),
    reading: makeReading({ lastReadAt: 1000 }),
  },
  makeBook(5, "The Dune"),
]

const READ_LATER = {
  ...makeBook(6, "Zuleika", { authors: ["Cy Cole"] }),
  reading: makeReading({ lastReadAt: 2000 }),
}

const openTable = (books = BOOKS) => {
  const shelved = shelve(books)
  const { result } = renderHook(() => useBookTable(shelved))
  return {
    ids: () =>
      result.current.getRowModel().rows.map(({ original }) => original.id),
    sortBy: (sort: Sort, isReversed: boolean) =>
      act(() => result.current.setSorting(sortingOf({ sort, isReversed }))),
  }
}

beforeEach(() => localStorage.clear())

it.each<[Sort, number[], number[]]>([
  // A book without an author is last both ways, and a series keeps its order.
  ["author", [1, 3, 2, 4, 5], [4, 3, 2, 1, 5]],
  ["title", [5, 4, 1, 3, 2], [2, 3, 1, 4, 5]],
  ["added", [5, 4, 3, 2, 1], [1, 2, 3, 4, 5]],
  // So are the books that were never read.
  ["read", [6, 4, 1, 3, 2, 5], [4, 6, 1, 3, 2, 5]],
])("sorts by %s, and the other way around", (sort, ids, reversed) => {
  const table = openTable(sort === "read" ? [...BOOKS, READ_LATER] : BOOKS)

  table.sortBy(sort, false)
  expect(table.ids()).toEqual(ids)
  table.sortBy(sort, true)
  expect(table.ids()).toEqual(reversed)
})

it.each([
  ["title-reversed", [2, 3, 1, 4, 5]],
  ["added", [5, 4, 3, 2, 1]],
  ["nonsense-reversed", [1, 3, 2, 4, 5]],
])("starts with the stored order %s", (stored, ids) => {
  localStorage.setItem("sort", stored)
  expect(openTable().ids()).toEqual(ids)
})
