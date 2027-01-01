import { z } from "zod"

import type { CoverSite, FoundCover } from "../shared/domain.ts"
import { withoutUnknown, type LookUpQuery } from "./calibre.ts"
import { bestFirst, searchTitle } from "./same-book.ts"
import type { Fetch } from "./picture.ts"

const TIMEOUT = 15_000

/** Enough to choose from. A classic has hundreds. */
const MAX_PER_SITE = 40

/** Publishers often give the same book another cover in the other country. */
const STORES = ["us", "gb"]

/** Open Library can have the same book as several works. */
const MAX_WORKS = 3

export type CoverQuery = Pick<LookUpQuery, "title" | "authors">

type Ask = (
  address: string,
  parameters: Record<string, string>,
) => Promise<unknown>

const AppleBook = z.object({
  trackName: z.string(),
  artistName: z.string(),
  artworkUrl100: z.url(),
})

const Work = z.object({
  // It becomes a part of an address.
  key: z.string().regex(/^\/works\/\w+$/),
  title: z.string(),
  author_name: z.array(z.string()).default([]),
})

/** The first picture is the cover. Below zero is one that was taken away. */
const Edition = z.object({
  covers: z.tuple([z.number().positive()], z.unknown()),
})

/** The items of a list that are as they should be. One that is not costs only itself. */
const readItems = <TItem>(list: unknown, item: z.ZodType<TItem>): TItem[] =>
  z
    .array(z.unknown())
    .parse(list)
    .flatMap((value) => item.safeParse(value).data ?? [])

/** The answers that came. Fails when something was asked and nothing answered. */
const answersTo = async <TAnswer>(
  asked: Promise<TAnswer>[],
  problem: string,
): Promise<TAnswer[]> => {
  const answers = await Promise.allSettled(asked)
  const answered = answers.filter((answer) => answer.status === "fulfilled")
  if (asked.length > 0 && answered.length === 0) throw new Error(problem)
  return answered.map(({ value }) => value)
}

const withoutDoubles = (covers: FoundCover[]): FoundCover[] => [
  ...new Map(covers.map((cover) => [cover.address, cover])).values(),
]

const askApple = async (query: CoverQuery, ask: Ask): Promise<FoundCover[]> => {
  const stores = await answersTo(
    STORES.map(async (country) => {
      const answer = await ask("https://itunes.apple.com/search", {
        term: [searchTitle(query.title), query.authors[0]].join(" ").trim(),
        media: "ebook",
        entity: "ebook",
        limit: "50",
        country,
      })
      const { results } = z.object({ results: z.unknown() }).parse(answer)
      return readItems(results, AppleBook)
    }),
    "Apple Books did not answer.",
  )
  const books = stores.flat().map((book) => ({
    title: book.trackName,
    author: book.artistName,
    // The last part is the size, and Apple makes any that is asked for.
    picture: book.artworkUrl100.replace(/\/[^/]*$/, ""),
  }))
  return bestFirst(query, books).map(({ picture, isSure }) => ({
    source: "Apple Books",
    preview: `${picture}/300x450bb.jpg`,
    address: `${picture}/1600x2400bb.jpg`,
    isSure,
  }))
}

/** Without the last part, Open Library gives an empty picture for one that it does not have. */
const openLibraryPicture = (id: number, size: "M" | "L"): string =>
  `https://covers.openlibrary.org/b/id/${id}-${size}.jpg?default=false`

const askOpenLibrary = async (
  query: CoverQuery,
  ask: Ask,
): Promise<FoundCover[]> => {
  const [author] = query.authors
  const answer = await ask("https://openlibrary.org/search.json", {
    title: searchTitle(query.title),
    ...(author && { author }),
    fields: "key,title,author_name",
    limit: "10",
  })
  const { docs } = z.object({ docs: z.unknown() }).parse(answer)
  const works = bestFirst(
    query,
    readItems(docs, Work).map(({ key, title, author_name }) => ({
      key,
      title,
      author: author_name.join(" "),
    })),
  ).slice(0, MAX_WORKS)
  const covers = await answersTo(
    works.map(async ({ key, isSure }) => {
      const editions = await ask(
        `https://openlibrary.org${key}/editions.json`,
        {
          limit: "200",
        },
      )
      const { entries } = z.object({ entries: z.unknown() }).parse(editions)
      return readItems(entries, Edition).map(({ covers: [id] }) => ({
        source: "Open Library",
        preview: openLibraryPicture(id, "M"),
        address: openLibraryPicture(id, "L"),
        isSure,
      }))
    }),
    "Open Library did not answer.",
  )
  return covers.flat()
}

const SITES: Record<
  CoverSite,
  {
    name: string
    search: (query: CoverQuery, ask: Ask) => Promise<FoundCover[]>
  }
> = {
  appleBooks: { name: "Apple Books", search: askApple },
  openLibrary: { name: "Open Library", search: askOpenLibrary },
}

/** Searches one website for covers of a book. */
export const findCovers = async (
  site: CoverSite,
  { title, authors }: CoverQuery,
  fetchFromWeb: Fetch,
): Promise<FoundCover[]> => {
  const signal = AbortSignal.timeout(TIMEOUT)
  const ask: Ask = async (address, parameters) => {
    const response = await fetchFromWeb(
      `${address}?${new URLSearchParams(parameters)}`,
      { credentials: "omit", signal },
    )
    if (!response.ok) throw new Error(`${address} answered ${response.status}.`)
    return response.json()
  }
  const query = { title, authors: withoutUnknown(authors) }
  const { name, search } = SITES[site]
  const covers = await search(query, ask).catch((error: unknown) => {
    console.error(error)
    throw new Error(
      `${name} does not answer. Check your internet connection, or try again later.`,
    )
  })
  return withoutDoubles(covers).slice(0, MAX_PER_SITE)
}
