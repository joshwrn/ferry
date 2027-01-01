import { describe, expect, it, vi } from "vitest"

import { findCovers } from "../find-covers.ts"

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
      { key: "/works/1", title: "Emma", author_name: ["Jane Austen"] },
      { key: "/works/2", title: "Persuasion", author_name: ["Jane Austen"] },
    ],
  },
  "/works/1/editions": {
    entries: [{ covers: [7, 8] }, { covers: [-1] }, {}, { covers: [7] }],
  },
}
const addresses = async (answers: Record<string, unknown>) =>
  (await findCovers(EMMA, web(answers))).map(({ address }) => address)

const FROM_APPLE = ["a", "b", "c"].map(
  (name) => `https://apple.test/${name}.png/1600x2400bb.jpg`,
)
const FROM_OPEN_LIBRARY = ["https://covers.openlibrary.org/b/id/7-L.jpg"]

describe("Searching for covers", () => {
  it("gives each cover of this book once, and none of another book", async () => {
    expect(await addresses(WEB)).toEqual([...FROM_APPLE, ...FROM_OPEN_LIBRARY])
  })

  it("sends the title and the first author, without cookies", async () => {
    const fetched = web(WEB)
    await findCovers({ ...EMMA, authors: ["Jane Austen", "X"] }, fetched)

    expect(fetched).toHaveBeenCalledWith(
      expect.stringContaining("term=Emma+Jane+Austen&"),
      { credentials: "omit", signal: expect.any(AbortSignal) },
    )
  })

  it("goes on without a site that does not answer", async () => {
    const away = new Error("No answer.")
    expect(await addresses({ ...WEB, "search.json": away })).toEqual(FROM_APPLE)
    expect(
      await addresses({ ...WEB, "country=us": away, "country=gb": away }),
    ).toEqual(FROM_OPEN_LIBRARY)
    expect(await addresses({ ...WEB, "country=gb": away })).toEqual([
      ...FROM_APPLE.slice(0, 2),
      ...FROM_OPEN_LIBRARY,
    ])
  })

  it("fails when no site answers", async () => {
    await expect(addresses({})).rejects.toThrow("do not answer")
  })

  it("finds a title that is not in Latin letters", async () => {
    const answers = {
      "country=": { results: [sold("戦争と平和", "トルストイ", "a")] },
    }
    const query = { title: "戦争と平和", authors: ["トルストイ"] }
    expect(await findCovers(query, web(answers))).toHaveLength(1)
  })
})
