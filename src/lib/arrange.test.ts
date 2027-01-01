import { expect, it } from "vitest"

import { makeBook, makeReading } from "@/test/fake-api"
import { sortBooks, type Sort } from "./arrange"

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

it.each<[Sort, number[]]>([
  ["author", [1, 3, 2, 4, 5]],
  ["title", [5, 4, 1, 3, 2]],
  ["added", [5, 4, 3, 2, 1]],
  ["read", [4, 5, 1, 3, 2]],
])("sorts by %s", (sort, ids) => {
  expect(sortBooks(BOOKS, sort).map(({ id }) => id)).toEqual(ids)
})
