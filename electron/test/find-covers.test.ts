import { describe, expect, it, vi } from "vitest"

import { COVER_SITES, type CoverSite } from "../../shared/domain.ts"
import { findCovers } from "../find-covers.ts"
import { bestFirst } from "../same-book.ts"

const EMMA = { title: "Emma (Annotated)", authors: ["Jane Austen"] }

const sold = (trackName: string, artistName: string, picture: string) => ({
  trackName,
  artistName,
  artworkUrl100: `https://apple.test/${picture}.png/100x100bb.jpg`,
})

/** Answers by a part of the address. An error is a site that does not answer. */
const web = (answers: Record<string, unknown>) =>
  vi.fn(async (address: string) => {
    const [, answer] =
      Object.entries(answers).find(([part]) => address.includes(part)) ?? []
    if (answer instanceof Error) throw answer
    return Response.json(answer, { status: answer ? 200 : 404 })
  })

const WEB = {
  "country=us": {
    results: [
      sold("Emma", "Jane Austen", "a"),
      sold("The Emma: A Novel", "Austen, Jane", "b"),
      sold("Emma's Secret", "Jane Austen", "other-title"),
      sold("Emma", "Alexander McCall Smith", "other-author"),
    ],
  },
  "country=gb": {
    results: [sold("Emma", "Jane Austen", "a"), sold("Emma", "J. Austen", "c")],
  },
  "search.json": {
    docs: [
      { key: "/works/OL1W", title: "Emma", author_name: ["Jane Austen"] },
      { key: "/works/OL2W", title: "Persuasion", author_name: ["Jane Austen"] },
    ],
  },
  "/works/OL1W/editions": {
    entries: [{ covers: [7, 8] }, { covers: [-1] }, {}, { covers: [7] }],
  },
}
const addresses = async (site: CoverSite, answers: Record<string, unknown>) =>
  (await findCovers(site, EMMA, web(answers))).map(({ address }) => address)
const everywhere = async (answers: Record<string, unknown>) => [
  ...(await addresses("appleBooks", answers)),
  ...(await addresses("openLibrary", answers)),
]

const FROM_APPLE = ["a", "b", "c"].map(
  (name) => `https://apple.test/${name}.png/1600x2400bb.jpg`,
)
const FROM_OPEN_LIBRARY = [
  "https://covers.openlibrary.org/b/id/7-L.jpg?default=false",
]

describe("Searching for covers", () => {
  it("gives each cover of this book once, and none of another book", async () => {
    expect(await everywhere(WEB)).toEqual([...FROM_APPLE, ...FROM_OPEN_LIBRARY])
  })

  it("sends the title and the first author, without cookies", async () => {
    const fetched = web(WEB)
    await findCovers(
      "appleBooks",
      { ...EMMA, authors: ["Jane Austen", "X"] },
      fetched,
    )

    expect(fetched).toHaveBeenCalledWith(
      expect.stringContaining("term=Emma+Jane+Austen&"),
      { credentials: "omit", signal: expect.any(AbortSignal) },
    )
  })

  it("goes on without a store that does not answer", async () => {
    const away = new Error("No answer.")
    expect(
      await addresses("appleBooks", { ...WEB, "country=gb": away }),
    ).toEqual(FROM_APPLE.slice(0, 2))
  })

  it.each(COVER_SITES)("fails when %s does not answer", async (site) => {
    vi.spyOn(console, "error").mockImplementationOnce(() => {})
    await expect(addresses(site, {})).rejects.toThrow("does not answer")
  })

  it("sends nothing else of the book", async () => {
    const fetched = web(WEB)
    const query = { title: "Emma", authors: ["Jane Austen", "Secondname"] }
    for (const site of COVER_SITES)
      await findCovers(
        site,
        { ...query, ...{ isbn: "9780141439587" } },
        fetched,
      )

    for (const [address] of fetched.mock.calls)
      expect(address).not.toMatch(/9780141439587|Secondname/)
  })

  it("passes over what a site gives in another form", async () => {
    const { results } = WEB["country=us"]
    const { docs } = WEB["search.json"]
    expect(
      await everywhere({
        ...WEB,
        "country=us": {
          results: [{ trackName: "Emma", artworkUrl100: null }, ...results],
        },
        "search.json": {
          docs: [{ key: "@evil.test/x", title: "Emma" }, { key: 1 }, ...docs],
        },
      }),
    ).toEqual([...FROM_APPLE, ...FROM_OPEN_LIBRARY])
  })

  it("keeps the covers of one work when another does not answer", async () => {
    const [emma] = WEB["search.json"].docs
    expect(
      await everywhere({
        ...WEB,
        "search.json": { docs: [{ ...emma, key: "/works/OL9W" }, emma] },
      }),
    ).toEqual([...FROM_APPLE, ...FROM_OPEN_LIBRARY])
  })
})

describe("Telling one book from another", () => {
  const sure = (title: string, author: string, found: [string, string]) =>
    bestFirst({ title, authors: author ? [author] : [] }, [
      { title: found[0], author: found[1] },
    ]).map(({ isSure }) => isSure)[0]

  it.each<[string, string, [string, string]]>([
    ["Emma (Annotated)", "Jane Austen", ["Emma", "Austen, Jane"]],
    [
      "Crime & Punishment",
      "F. Dostoevsky",
      ["Crime and Punishment", "Fyodor Dostoevsky"],
    ],
    ["戦争と平和", "トルストイ", ["戦争と平和", "トルストイ"]],
    ["칼의 노래", "김 훈", ["칼의 노래", "김 훈"]],
    ["Emma", "", ["Emma", "Jane Austen"]],
  ])("is sure of %s by %s", (title, author, found) => {
    expect(sure(title, author, found)).toBe(true)
  })

  it("is less sure of another subtitle", () => {
    expect(sure("Emma", "Jane Austen", ["Emma: A Novel", "Jane Austen"])).toBe(
      false,
    )
  })

  it.each<[string, string, [string, string]]>([
    [
      "Dune: House Atreides",
      "Brian Herbert",
      ["Dune: House Corrino", "Brian Herbert"],
    ],
    ["Dune", "Frank Herbert", ["Dune: House Corrino", "Brian Herbert"]],
    ["Dune", "Frank Herbert", ["Dune Messiah", "Frank Herbert"]],
    ["???", "A. Writer", ["!!!", "A. Writer"]],
  ])("does not take %s by %s for another", (title, author, found) => {
    expect(sure(title, author, found)).toBeUndefined()
  })
})
