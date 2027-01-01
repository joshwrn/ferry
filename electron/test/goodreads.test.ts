import { expect, it } from "vitest"

import { goodreadsSearchFor } from "../goodreads.ts"

it("searches Goodreads for the title, without what stands in brackets", () => {
  expect(goodreadsSearchFor("Dune (Annotated)")).toBe(
    "https://www.goodreads.com/search?q=Dune",
  )
})

it("keeps a title inside the search, whatever is in it", () => {
  const title = "Q&A: 100% #1? /../ https://example.com Les Misérables"
  const address = new URL(goodreadsSearchFor(title))

  expect(address.origin + address.pathname).toBe(
    "https://www.goodreads.com/search",
  )
  expect([...address.searchParams]).toEqual([["q", title]])
  expect(address.hash).toBe("")
})

it("cuts a title that no search would take", () => {
  const address = goodreadsSearchFor("(".repeat(1_000_000))

  expect(address.length).toBeLessThan(1000)
})
