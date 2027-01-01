import { describe, expect, it } from "vitest"

import type { BookFile, KindleFile } from "../book-files.ts"
import { pairBooks } from "../pairs.ts"

let lastId = 0

/** A file whose text and whose contents have these keys. */
const file = (
  title: string | null,
  textKey: string | null,
  contentsKey: string,
  author = "Ann",
): KindleFile => ({
  id: ++lastId,
  path: `/${contentsKey}.epub`,
  size: 1,
  modifiedAt: 1,
  addedAt: 1,
  epub: {
    details: {
      title,
      authors: [author],
      series: null,
      description: null,
      publisher: null,
      year: null,
      language: null,
      tags: [],
      isbn: null,
    },
    hasCover: false,
    coverType: "image/jpeg",
    textKey,
    contentsKey,
    lock: null,
  },
  problem: null,
  reading: null,
  hasKoreaderDetails: false,
})

const broken = (): KindleFile => ({
  ...file(null, null, "broken"),
  epub: null,
  problem: "Damaged.",
})

const states = (library: BookFile[], kindle: KindleFile[] | null): string[] =>
  pairBooks(library, kindle).map(({ state }) => state)

describe("The state of a book", () => {
  it.each([
    ["synced", file("A", "t", "c"), file("A", "t", "c")],
    ["changed", file("A", "t", "c2"), file("Old A", "t", "c1")],
    ["otherEdition", file("A", "t1", "c1"), file("a", "t2", "c2")],
  ])("is %s", (state, library, kindle) => {
    expect(states([library], [kindle])).toEqual([state])
  })

  it("is missing or only on the Kindle without a pair", () => {
    const library = file("A", "t1", "c1")

    expect(states([library], [file("B", "t2", "c2")])).toEqual([
      "missing",
      "onlyOnKindle",
    ])
    expect(states([library], [file("A", "t2", "c2", "Bob")])).toEqual([
      "missing",
      "onlyOnKindle",
    ])
  })

  it("is unknown until a Kindle was seen", () => {
    expect(states([file("A", "t", "c"), broken()], null)).toEqual([
      "unknown",
      "unreadable",
    ])
  })

  it("never pairs a book that cannot be read", () => {
    expect(states([broken()], [broken()])).toEqual([
      "unreadable",
      "onlyOnKindle",
    ])
  })

  it("never takes two books without a text key for the same text", () => {
    expect(states([file("A", null, "c1")], [file("B", null, "c2")])).toEqual([
      "missing",
      "onlyOnKindle",
    ])
  })

  it("never pairs by a name that is not there", () => {
    expect(states([file(null, "t1", "c1")], [file(null, "t2", "c2")])).toEqual([
      "missing",
      "onlyOnKindle",
    ])
  })
})

it("prefers the surest pair, whatever the order", () => {
  const same = file("A", "t", "c")
  const older = file("A", "t", "c-old")
  const pairs = pairBooks([older, same], [file("A", "t", "c")])

  expect(pairs.find(({ state }) => state === "synced")?.library).toBe(same)
  expect(pairs.find(({ state }) => state === "missing")?.library).toBe(older)
})

it("gives each of two equal books in the Library a copy of its own", () => {
  const library = [file("A", "t", "c"), file("A", "t", "c")]

  expect(states(library, [file("A", "t", "c")])).toEqual(["synced", "missing"])
  expect(states(library, [file("A", "t", "c"), file("A", "t", "c")])).toEqual([
    "synced",
    "synced",
  ])
})
