import { z } from "zod"

import type { FoundCover } from "../shared/domain.ts"

const TIMEOUT = 15_000

/** Enough to choose from. A classic has hundreds. */
const MAX_PER_SITE = 40

/** Publishers often give the same book another cover in the other country. */
const STORES = ["us", "gb"]

/** A book can be there more than once. */
const MAX_WORKS = 3

type Fetch = (address: string, init: RequestInit) => Promise<Response>

export type CoverQuery = { title: string; authors: string[] }

const simplify = (text: string): string =>
  text
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{M}/gu, "")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()

/** A title without what comes after it, such as "(Annotated)" or ": A Novel". */
const mainTitle = (title: string): string =>
  title.split(/[:;([]| [-–—] /)[0]?.trim() || title

const simpleTitle = (title: string): string =>
  simplify(mainTitle(title)).replace(/^(the|an?) /, "")

/** A site also gives other books by the author, and books about this one. */
const isSameBook = (
  query: CoverQuery,
  found: { title: string; author: string },
): boolean => {
  const names = simplify(found.author).split(" ")
  const wanted = simplify(query.authors.join(" ")).split(" ")
  return (
    simpleTitle(found.title) === simpleTitle(query.title) &&
    (query.authors.length === 0 ||
      // An initial says little.
      wanted.some((name) => name.length > 1 && names.includes(name)))
  )
}

const AppleAnswer = z.object({
  results: z.array(
    z.object({
      trackName: z.string().default(""),
      artistName: z.string().default(""),
      artworkUrl100: z.string().default(""),
    }),
  ),
})

const WorksAnswer = z.object({
  docs: z.array(
    z.object({
      key: z.string(),
      title: z.string(),
      author_name: z.array(z.string()).default([]),
    }),
  ),
})

const EditionsAnswer = z.object({
  entries: z.array(
    z.object({ covers: z.array(z.number().nullable()).nullish() }),
  ),
})

/** Searches Apple Books and Open Library for covers of a book. Fails only when neither answers. */
export const findCovers = async (
  query: CoverQuery,
  fetchFromWeb: Fetch,
): Promise<FoundCover[]> => {
  const signal = AbortSignal.timeout(TIMEOUT)
  const ask = async <TAnswer>(
    address: string,
    parameters: Record<string, string>,
    answer: z.ZodType<TAnswer>,
  ): Promise<TAnswer> => {
    const response = await fetchFromWeb(
      `${address}?${new URLSearchParams(parameters)}`,
      { credentials: "omit", signal },
    )
    if (!response.ok) throw new Error(`${address} answered ${response.status}.`)
    return answer.parse(await response.json())
  }
  const title = mainTitle(query.title)
  const author = query.authors[0] ?? ""

  const askApple = async (country: string): Promise<FoundCover[]> => {
    const { results } = await ask(
      "https://itunes.apple.com/search",
      {
        term: `${title} ${author}`.trim(),
        media: "ebook",
        entity: "ebook",
        limit: "50",
        country,
      },
      AppleAnswer,
    )
    return results
      .filter(
        ({ trackName, artistName, artworkUrl100 }) =>
          artworkUrl100 !== "" &&
          isSameBook(query, { title: trackName, author: artistName }),
      )
      .map(({ artworkUrl100 }) => {
        // The last part is the size, and Apple makes any that is asked for.
        const picture = artworkUrl100.replace(/\/[^/]*$/, "")
        return {
          source: "Apple Books",
          preview: `${picture}/300x450bb.jpg`,
          address: `${picture}/1600x2400bb.jpg`,
        }
      })
  }

  const askOpenLibrary = async (): Promise<FoundCover[]> => {
    const { docs } = await ask(
      "https://openlibrary.org/search.json",
      {
        title,
        ...(author && { author }),
        fields: "key,title,author_name",
        limit: "10",
      },
      WorksAnswer,
    )
    const works = docs
      .filter((work) =>
        isSameBook(query, {
          title: work.title,
          author: work.author_name.join(" "),
        }),
      )
      .slice(0, MAX_WORKS)
    const answers = await Promise.all(
      works.map(({ key }) =>
        ask(
          `https://openlibrary.org${key}/editions.json`,
          { limit: "200" },
          EditionsAnswer,
        ),
      ),
    )
    return (
      answers
        .flatMap(({ entries }) => entries)
        // The others are of the back, or of a page.
        .map(({ covers }) => covers?.[0] ?? 0)
        // Below zero is a cover that was taken away.
        .filter((id) => id > 0)
        .map((id) => ({
          source: "Open Library",
          preview: `https://covers.openlibrary.org/b/id/${id}-M.jpg`,
          address: `https://covers.openlibrary.org/b/id/${id}-L.jpg`,
        }))
    )
  }

  const answers = await Promise.allSettled([
    Promise.allSettled(STORES.map(askApple)).then((stores) => {
      const answered = stores.filter((store) => store.status === "fulfilled")
      if (answered.length === 0) throw new Error("Apple Books did not answer.")
      return answered.flatMap(({ value }) => value)
    }),
    askOpenLibrary(),
  ])
  const answered = answers.filter((answer) => answer.status === "fulfilled")
  if (answered.length === 0)
    throw new Error("Apple Books and Open Library do not answer.")
  return answered.flatMap(({ value }) =>
    [...new Map(value.map((cover) => [cover.address, cover])).values()].slice(
      0,
      MAX_PER_SITE,
    ),
  )
}
