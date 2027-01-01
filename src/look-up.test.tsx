import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Book, FoundCover, FoundDetails, Shelf } from "@shared/domain"

import { makeBook, makeShelf } from "@/test/fake-api"
import { book, openApp } from "@/test/open-app"

vi.mock(import("@/lib/fit-cover"), async (original) => ({
  ...(await original()),
  // jsdom can decode no picture.
  fitCover: vi.fn(async (_file, type) => `data:${type};base64,AAEC`),
}))

const EMMA = makeBook(1, "Emma", {
  authors: ["Jane Austen"],
  publisher: "Penguin",
  tags: ["Romance"],
})
const DUNE = makeBook(2, "Dune", { description: "<p>Sand</p>", tags: ["Sand"] })

const FOUND: FoundDetails = {
  id: "first",
  details: {
    title: "Emma (Annotated)",
    authors: ["Jane Austen"],
    series: { name: "Classics", number: 3 },
    description: "<p>A <b>match</b>maker</p>",
    publisher: "Independently Published",
    year: "2018",
    language: "en",
    tags: ["Romance"],
  },
  cover: {
    source: "Google",
    preview: "https://google.test/first/small",
    address: "https://google.test/first/large",
    isSure: true,
  },
}

const open = async (parts: Partial<Shelf> = {}) => {
  const main = await openApp(makeShelf({ books: [EMMA, DUNE], ...parts }))
  main.api.lookUp.mockResolvedValue([FOUND])
  return main
}
const startFromMenu = async (
  { user }: Awaited<ReturnType<typeof open>>,
  label: RegExp,
): Promise<void> => {
  await user.pointer({ keys: "[MouseRight]", target: book("Emma") })
  await user.click(await screen.findByRole("menuitem", { name: label }))
}
const dialog = (): HTMLElement => screen.getByRole("dialog")
const activeElement = (): HTMLElement => document.activeElement as HTMLElement
const box = (name: string): HTMLElement =>
  within(dialog()).getByRole("checkbox", { name: `Take the ${name}` })

beforeEach(() => localStorage.clear())

describe("Looking up a book", () => {
  it("shows what is new, and ticks only what the book does not have", async () => {
    const main = await open()
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")

    expect(main.api.lookUp).toHaveBeenCalledExactlyOnceWith(1, "title")
    for (const name of ["series", "description", "year", "language"])
      expect(box(name)).toBeChecked()
    for (const name of ["title", "publisher"])
      expect(box(name)).not.toBeChecked()
    // These two are the same.
    expect(within(dialog()).queryByText("Authors")).toBeNull()
    expect(within(dialog()).queryByText("Tags")).toBeNull()
  })

  it("saves what is ticked at once", async () => {
    const main = await open()
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    await main.user.click(box("title"))
    for (const name of ["series", "language"]) await main.user.click(box(name))
    await main.user.click(
      within(dialog()).getByRole("button", { name: /^Use/ }),
    )

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await waitFor(() =>
      expect(main.api.updateBook).toHaveBeenCalledExactlyOnceWith(1, {
        details: {
          title: "Emma (Annotated)",
          description: "<p>A matchmaker</p>",
          year: "2018",
        },
        cover: new Uint8Array([0, 1, 2]),
      }),
    )
  })

  it("keeps what could not be saved in the form", async () => {
    const main = await open()
    main.api.updateBook.mockRejectedValueOnce(new Error("The disk is full."))
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    await main.user.click(
      within(dialog()).getByRole("button", { name: /^Use/ }),
    )

    expect(await screen.findByRole("alert")).toHaveTextContent("full")
    expect(screen.getByRole("textbox", { name: "Year" })).toHaveValue("2018")
    await main.user.click(screen.getByRole("button", { name: /^Save/ }))
    await waitFor(() => expect(main.api.updateBook).toHaveBeenCalledTimes(2))
  })

  it("saves what was typed first, and does not search when that fails", async () => {
    const main = await open()
    await main.user.click(book("Emma"))
    main.api.updateBook.mockRejectedValueOnce(new Error("The disk is full."))
    await main.user.type(screen.getByRole("textbox", { name: "Title" }), "!")
    await main.user.click(screen.getByRole("button", { name: /^Look up/ }))

    expect(await screen.findByRole("alert")).toHaveTextContent("full")
    expect(main.api.lookUp).not.toHaveBeenCalled()

    await main.user.click(screen.getByRole("button", { name: /^Look up/ }))
    await waitFor(() => expect(main.api.lookUp).toHaveBeenCalledOnce())
  })

  it.each<[string, FoundDetails[], RegExp]>([
    ["nothing is found", [], /^Nothing found/],
    [
      "nothing is new",
      [{ id: "same", details: EMMA.details, cover: null }],
      /^Nothing new found/,
    ],
  ])("says so when %s", async (_what, found, text) => {
    const main = await open()
    main.api.lookUp.mockResolvedValue(found)
    await startFromMenu(main, /^Look up details/)

    expect(await screen.findByText(text)).toBeVisible()
    expect(screen.queryByRole("button", { name: /^Use/ })).toBeNull()
  })

  it("ends when it is closed, and searches anew the next time", async () => {
    const main = await open()
    main.api.lookUp.mockReturnValueOnce(new Promise(() => {}))
    await startFromMenu(main, /^Look up details/)
    expect(await screen.findByText(/^Searching for details/)).toBeVisible()
    await main.user.click(
      within(dialog()).getByRole("button", { name: "Cancel" }),
    )
    await waitFor(() =>
      expect(main.api.stop).toHaveBeenCalledExactlyOnceWith("lookUp"),
    )
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())

    for (const times of [2, 3]) {
      await startFromMenu(main, /^Look up details/)
      await screen.findByText("Emma (Annotated)")
      expect(main.api.lookUp).toHaveBeenCalledTimes(times)
      await main.user.keyboard("{Escape}")
      await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    }
  })

  it("does not come back when its book was away", async () => {
    const kindle = { ...makeShelf().kindle, folder: "/Volumes/Kindle" }
    const dune: Book = { ...DUNE, state: "missing" }
    const main = await open({
      books: [{ ...EMMA, state: "missing" }, dune],
      kindle,
    })
    await main.user.click(screen.getByRole("button", { name: /not on Kindle/ }))
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    act(() => main.changeShelf(makeShelf({ books: [EMMA, dune], kindle })))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await main.user.click(screen.getByRole("button", { name: /not on Kindle/ }))
    await main.user.click(book("Emma"))

    expect(screen.queryByRole("dialog")).toBeNull()
    expect(main.api.lookUp).toHaveBeenCalledOnce()
  })

  it("can be tried again", async () => {
    const main = await open()
    main.api.lookUp.mockRejectedValueOnce(new Error("No internet."))
    await startFromMenu(main, /^Look up details/)
    expect(await screen.findByRole("alert")).toHaveTextContent("No internet.")
    await main.user.click(screen.getByRole("button", { name: "Try again" }))

    expect(await screen.findByText("Emma (Annotated)")).toBeVisible()
  })

  it("searches again when the one before was cancelled", async () => {
    const main = await open()
    main.api.lookUp.mockReturnValueOnce(new Promise(() => {}))
    await startFromMenu(main, /^Look up details/)
    await main.user.click(await screen.findByRole("button", { name: "Cancel" }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await startFromMenu(main, /^Look up details/)

    expect(await screen.findByText("Emma (Annotated)")).toBeVisible()
  })

  it("has the keyboard, and gives it to the form with what is taken", async () => {
    const main = await open()
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    await waitFor(() => expect(dialog()).toContainElement(activeElement()))
    await main.user.click(
      within(dialog()).getByRole("button", { name: /^Use/ }),
    )

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(screen.getByRole("textbox", { name: "Title" })).toHaveFocus()
  })

  it("ticks nothing when it found another book", async () => {
    const main = await open()
    main.api.lookUp.mockResolvedValueOnce([
      {
        ...FOUND,
        details: { ...FOUND.details, title: "It", authors: ["Stephen King"] },
      },
    ])
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("It")
    await screen.findByText("No covers found.")

    for (const each of within(dialog()).getAllByRole("checkbox"))
      expect(each).not.toBeChecked()
    expect(screen.getByRole("button", { name: /^Use/ })).toBeDisabled()
  })

  it("is off without calibre, and says why", async () => {
    const main = await open({ hasCalibre: false })
    await main.user.pointer({ keys: "[MouseRight]", target: book("Emma") })

    expect(
      await screen.findByRole("menuitem", { name: /needs calibre/ }),
    ).toHaveAttribute("aria-disabled", "true")
  })
})

describe("Choosing another match", () => {
  const SECOND: FoundDetails = {
    id: "second",
    details: {
      ...FOUND.details,
      title: "Emma: A Novel",
      publisher: "Knopf",
      year: "2007",
    },
    cover: {
      source: "Google",
      preview: "https://google.test/second/small",
      address: "https://google.test/second/large",
      isSure: true,
    },
  }
  const pick = async (
    { user }: Awaited<ReturnType<typeof open>>,
    name: RegExp,
  ): Promise<void> => {
    await user.click(await screen.findByRole("button", { name: /editions/ }))
    await user.click(await screen.findByRole("menuitemradio", { name }))
    await waitFor(() => expect(screen.queryByRole("menu")).toBeNull())
  }

  it("shows the first, and takes the details of the one that is picked", async () => {
    const main = await open()
    main.api.lookUp.mockResolvedValue([FOUND, SECOND])
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    expect(screen.getByRole("button", { name: "2 editions" })).toBeVisible()
    await main.user.click(box("publisher"))
    await pick(main, /2007 · English · Knopf/)

    expect(within(dialog()).getByText("Emma: A Novel")).toBeVisible()
    expect(within(dialog()).queryByText("Emma (Annotated)")).toBeNull()
    expect(box("publisher")).toBeChecked()
    await main.user.click(
      within(dialog()).getByRole("button", { name: /^Use/ }),
    )
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    await waitFor(() =>
      expect(main.api.updateBook).toHaveBeenCalledExactlyOnceWith(1, {
        details: expect.objectContaining({ publisher: "Knopf", year: "2007" }),
        cover: new Uint8Array([0, 1, 2]),
      }),
    )
  })

  it("puts the cover of the picked one first", async () => {
    const main = await open({ books: [{ ...EMMA, coverKey: "k" }, DUNE] })
    main.api.lookUp.mockResolvedValue([FOUND, SECOND])
    main.api.findCovers.mockImplementation(async (_id, site) =>
      site === "appleBooks"
        ? [
            {
              source: "Apple Books",
              preview: "https://apple.test/1/small",
              address: "https://apple.test/1/large",
              isSure: true,
            },
          ]
        : [],
    )
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    await pick(main, /Knopf/)

    const [now, first] = within(dialog()).getAllByRole("radio")
    expect(now).toBeChecked()
    await main.user.click(first as HTMLElement)
    await main.user.click(
      within(dialog()).getByRole("button", { name: /^Use/ }),
    )
    await waitFor(() =>
      expect(main.api.downloadPicture).toHaveBeenLastCalledWith(
        SECOND.cover?.address,
      ),
    )
  })

  it("can pick from others when the first has nothing new", async () => {
    const main = await open()
    main.api.lookUp.mockResolvedValue([
      { id: "same", details: EMMA.details, cover: null },
      SECOND,
    ])
    await startFromMenu(main, /^Look up details/)
    await screen.findByText(/^Nothing new found/)
    await pick(main, /Knopf/)

    expect(within(dialog()).getByText("Emma: A Novel")).toBeVisible()
  })

  it("trusts the user with a book that seems to be another one", async () => {
    const main = await open()
    const other = { title: "It", authors: ["Stephen King"] }
    main.api.lookUp.mockResolvedValue([
      FOUND,
      { ...SECOND, details: { ...SECOND.details, ...other } },
    ])
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    await pick(main, /Stephen King/)

    expect(box("year")).toBeChecked()
    expect(box("title")).not.toBeChecked()
  })

  it("shows the one with the same ISBN while it searches for others", async () => {
    const isbn = "9780143107712"
    const main = await open({
      books: [{ ...EMMA, details: { ...EMMA.details, isbn } }, DUNE],
    })
    const others = Promise.withResolvers<FoundDetails[]>()
    main.api.lookUp.mockImplementation((_id, way) =>
      way === "isbn" ? Promise.resolve([FOUND]) : others.promise,
    )
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    expect(screen.getByText("Searching…")).toBeVisible()
    await act(async () => others.resolve([SECOND, FOUND]))

    expect(
      await screen.findByRole("button", { name: "2 editions" }),
    ).toBeVisible()
    expect(within(dialog()).getByText("Emma (Annotated)")).toBeVisible()
  })

  it("does not change what is shown when the one with the same ISBN comes last", async () => {
    const main = await open({
      books: [{ ...EMMA, details: { ...EMMA.details, isbn: "1" } }, DUNE],
    })
    const late = Promise.withResolvers<FoundDetails[]>()
    main.api.lookUp.mockImplementation(async (_id, way) =>
      way === "title" ? [FOUND] : late.promise,
    )
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    await main.user.click(box("publisher"))
    // So that the second one is later.
    await new Promise((resolve) => setTimeout(resolve, 5))
    await act(async () => late.resolve([SECOND]))

    await screen.findByRole("button", { name: "2 editions" })
    expect(within(dialog()).getByText("Emma (Annotated)")).toBeVisible()
  })

  it("keeps a picked cover while the details come from another one", async () => {
    const main = await open({ books: [{ ...EMMA, coverKey: "k" }, DUNE] })
    main.api.lookUp.mockResolvedValue([FOUND, SECOND])
    await startFromMenu(main, /^Look up details/)
    await main.user.click(
      await within(dialog()).findByRole("radio", { name: /from Google$/ }),
    )
    await pick(main, /Knopf/)
    await main.user.click(
      within(dialog()).getByRole("button", { name: /^Use cover and/ }),
    )

    await waitFor(() =>
      expect(main.api.downloadPicture).toHaveBeenLastCalledWith(
        FOUND.cover?.address,
      ),
    )
  })

  it("is no error when only the search for others fails", async () => {
    const main = await open({
      books: [{ ...EMMA, details: { ...EMMA.details, isbn: "1" } }, DUNE],
    })
    main.api.lookUp.mockImplementation(async (_id, way) => {
      if (way === "isbn") return [FOUND]
      throw new Error("No internet.")
    })
    await startFromMenu(main, /^Look up details/)

    expect(await screen.findByText("Emma (Annotated)")).toBeVisible()
    await waitFor(() => expect(screen.queryByText("Searching…")).toBeNull())
    expect(screen.queryByText("No internet.")).toBeNull()
    main.api.lookUp.mockResolvedValue([FOUND, SECOND])
    await main.user.click(screen.getByRole("button", { name: "Search again" }))
    expect(
      await screen.findByRole("button", { name: "2 editions" }),
    ).toBeVisible()
  })
})

describe("Choosing a cover", () => {
  const cover = (number: number): FoundCover => ({
    source: "Apple Books",
    preview: `https://apple.test/${number}/small`,
    address: `https://apple.test/${number}/large`,
    isSure: number > 1,
  })
  const COVERS = Array.from({ length: 20 }, (_, index) => cover(index + 1))
  const choices = (): HTMLElement[] => within(dialog()).getAllByRole("radio")
  const choice = (name: RegExp): HTMLElement =>
    within(dialog()).getByRole("radio", { name })
  const use = async ({ user }: Awaited<ReturnType<typeof open>>) => {
    await user.click(within(dialog()).getByRole("button", { name: /^Use/ }))
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
  }
  const openCovers = async (coverKey: string | null = "k") => {
    const main = await open({ books: [{ ...EMMA, coverKey }, DUNE] })
    main.api.findCovers.mockImplementation(async (_id, site) =>
      site === "appleBooks" ? COVERS : [],
    )
    return main
  }

  it("does not wait for the details, and saves the large picture", async () => {
    const main = await openCovers()
    main.api.lookUp.mockReturnValueOnce(new Promise(() => {}))
    await startFromMenu(main, /^Look up details/)
    await main.user.click(
      await within(dialog()).findByRole("radio", { name: /^Cover 3,/ }),
    )
    // The dialog has downloaded it too.
    main.api.downloadPicture.mockClear()
    await use(main)

    expect(main.api.downloadPicture).toHaveBeenLastCalledWith(cover(3).address)
    await waitFor(() =>
      expect(main.api.updateBook).toHaveBeenCalledExactlyOnceWith(1, {
        details: {},
        cover: new Uint8Array([0, 1, 2]),
      }),
    )
  })

  it("shows the details while it still searches for covers, and counts what is taken", async () => {
    const main = await openCovers()
    const covers = Promise.withResolvers<FoundCover[]>()
    main.api.findCovers.mockImplementation((_id, site) =>
      site === "appleBooks" ? covers.promise : Promise.resolve([]),
    )
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    expect(within(dialog()).getByText("Searching for covers…")).toBeTruthy()
    await act(async () => covers.resolve(COVERS))
    await within(dialog()).findByRole("radio", { name: /^Cover 1,/ })
    const button = (): HTMLElement =>
      within(dialog()).getByRole("button", { name: /^Use/ })
    expect(button()).toHaveTextContent(/^Use 4 details$/)
    await main.user.click(choice(/^Cover 1,/))
    expect(button()).toHaveTextContent(/^Use cover and 4 details$/)
  })

  it("shows the large picture of the chosen one", async () => {
    const main = await openCovers()
    main.api.downloadPicture.mockImplementation(
      async (address) => new Uint8Array([address === cover(3).address ? 9 : 7]),
    )
    await startFromMenu(main, /^Look up details/)
    await main.user.click(
      await within(dialog()).findByRole("radio", { name: /^Cover 3,/ }),
    )

    // The bytes of the large one, where each small one is a 7.
    const large = (): Element | null =>
      dialog().querySelector('img[src="data:image/jpeg;base64,CQ=="]')
    await waitFor(() => expect(large()).toBeInTheDocument())
    expect(main.api.downloadPicture).not.toHaveBeenCalledWith(cover(2).address)

    // The small one is under it.
    fireEvent.error(large() as Element)
    expect(large()).toBeNull()
    expect(choice(/^Cover 3,/)).toBeChecked()
  })

  it("keeps the cover of the book until another is chosen", async () => {
    const main = await openCovers()
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    await within(dialog()).findByRole("radio", { name: /^Cover 1,/ })
    expect(choice(/^Keep/)).toBeChecked()
    await use(main)

    expect(main.api.downloadPicture).not.toHaveBeenCalledWith(cover(1).address)
  })

  it("starts with the first sure one for a book without a cover, and not with a broken one", async () => {
    const main = await openCovers(null)
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    await within(dialog()).findByRole("radio", { name: /^Cover 2,/ })
    expect(choice(/^Cover 2,/)).toBeChecked()

    const picture = await waitFor(() => {
      const found = choice(/^Cover 2,/).parentElement?.querySelector("img")
      expect(found).toBeTruthy()
      return found as HTMLImageElement
    })
    fireEvent.error(picture)
    expect(choices()).toHaveLength(21)
    expect(choice(/^Cover 2,/)).toBeChecked()
    main.api.downloadPicture.mockClear()
    await use(main)
    expect(main.api.downloadPicture).toHaveBeenLastCalledWith(cover(3).address)
  })

  it("shows what one site found while another is slow, and adds the rest at the end", async () => {
    const main = await openCovers()
    const slow = Promise.withResolvers<FoundCover[]>()
    main.api.lookUp.mockReturnValue(new Promise(() => {}))
    main.api.findCovers.mockImplementation(async (_id, site) =>
      site === "openLibrary"
        ? [{ ...cover(30), source: "Open Library" }]
        : slow.promise,
    )
    await startFromMenu(main, /^Look up details/)
    await within(dialog()).findByRole("radio", { name: /^Cover 1,/ })
    expect(within(dialog()).getByText("Searching for covers…")).toBeTruthy()
    // So that the second one is later.
    await new Promise((resolve) => setTimeout(resolve, 5))
    await act(async () => slow.resolve(COVERS))

    await waitFor(() => expect(choices()).toHaveLength(22))
    expect(choice(/^Cover 1,/)).toHaveAccessibleName(
      "Cover 1, from Open Library",
    )
    expect(screen.queryByText("Searching for covers…")).toBeNull()
  })

  it("shows every cover, and the one of the match last", async () => {
    const main = await openCovers()
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")

    // With the one that the book has.
    await waitFor(() => expect(choices()).toHaveLength(22))
    expect(choices().at(-1)).toHaveAccessibleName("Cover 21, from Google")
  })

  it("does not search for a book that can have no other cover", async () => {
    const main = await open({ books: [{ ...EMMA, coverType: null }] })
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")

    expect(main.api.findCovers).not.toHaveBeenCalled()
    expect(within(dialog()).queryByRole("radio")).toBeNull()
  })

  it("is saved in a book that has no author", async () => {
    const main = await open({
      books: [makeBook(1, "Emma", { description: "x" }), DUNE],
    })
    main.api.lookUp.mockResolvedValue([])
    main.api.findCovers.mockImplementation(async (_id, site) =>
      site === "appleBooks" ? COVERS : [],
    )
    await startFromMenu(main, /^Look up details/)
    await main.user.click(
      await within(dialog()).findByRole("radio", { name: /^Cover 3,/ }),
    )
    await use(main)

    await waitFor(() =>
      expect(main.api.updateBook).toHaveBeenCalledExactlyOnceWith(1, {
        details: {},
        cover: new Uint8Array([0, 1, 2]),
      }),
    )
  })

  it("does not save what is typed while it is downloaded", async () => {
    const main = await openCovers()
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    await main.user.click(
      await within(dialog()).findByRole("radio", { name: /^Cover 3,/ }),
    )
    const picture = Promise.withResolvers<Uint8Array>()
    main.api.downloadPicture.mockReturnValue(picture.promise)
    await use(main)
    const title = screen.getByRole("textbox", { name: "Title" })
    await main.user.clear(title)
    await act(async () => picture.resolve(new Uint8Array([7])))

    await waitFor(() => expect(main.api.updateBook).toHaveBeenCalledOnce())
    const [, edit] = main.api.updateBook.mock.calls[0] ?? []
    expect(edit?.details).toMatchObject({ year: "2018" })
    expect(edit?.details).not.toHaveProperty("title")
    expect(edit?.cover).not.toBeNull()
    expect(title).toHaveValue("")
  })

  it("can be dropped while it is downloaded", async () => {
    const main = await openCovers()
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    await main.user.click(
      await within(dialog()).findByRole("radio", { name: /^Cover 3,/ }),
    )
    const picture = Promise.withResolvers<Uint8Array>()
    main.api.downloadPicture.mockReturnValue(picture.promise)
    await use(main)
    await main.user.click(screen.getByRole("button", { name: "Revert" }))
    await act(async () => picture.resolve(new Uint8Array([7])))

    expect(main.api.updateBook).not.toHaveBeenCalled()
  })

  it("says why when one site fails and the other has none", async () => {
    const main = await open()
    main.api.lookUp.mockResolvedValue([])
    main.api.findCovers.mockImplementation(async (_id, site) => {
      if (site === "openLibrary") return []
      throw new Error("No answer.")
    })
    await startFromMenu(main, /^Look up details/)

    expect(await screen.findByText("No answer.")).toBeVisible()
    expect(screen.getByRole("button", { name: "Try again" })).toBeVisible()
  })

  it("does not keep the details out of the book when it cannot be downloaded", async () => {
    const main = await openCovers()
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    await main.user.click(
      await within(dialog()).findByRole("radio", { name: /^Cover 3,/ }),
    )
    main.api.downloadPicture.mockRejectedValue(new Error("No answer."))
    await use(main)

    await waitFor(() =>
      expect(main.api.updateBook).toHaveBeenCalledExactlyOnceWith(1, {
        details: expect.objectContaining({ year: "2018" }),
        cover: null,
      }),
    )
    expect(screen.getByText(/could not be downloaded/)).toBeVisible()
  })

  it("is saved when the user leaves a book that had no author", async () => {
    const main = await open({
      books: [makeBook(1, "Emma", { description: "x" }), DUNE],
    })
    main.api.findCovers.mockImplementation(async (_id, site) =>
      site === "appleBooks" ? COVERS : [],
    )
    await startFromMenu(main, /^Look up details/)
    await main.user.click(
      await within(dialog()).findByRole("radio", { name: /^Cover 3,/ }),
    )
    await screen.findByText("Emma (Annotated)")
    const picture = Promise.withResolvers<Uint8Array>()
    main.api.downloadPicture.mockReturnValue(picture.promise)
    await use(main)
    await main.user.click(book("Dune"))
    await act(async () => picture.resolve(new Uint8Array([7])))

    await waitFor(() =>
      expect(main.api.updateBook).toHaveBeenCalledWith(1, {
        details: {},
        cover: new Uint8Array([0, 1, 2]),
      }),
    )
  })

  it("can be searched for again", async () => {
    const main = await openCovers()
    main.api.findCovers
      .mockRejectedValueOnce(new Error("No answer."))
      .mockRejectedValueOnce(new Error("No answer."))
    main.api.lookUp.mockResolvedValue([{ ...FOUND, cover: null }])
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    await main.user.click(
      await screen.findByRole("button", { name: "Try again" }),
    )

    await waitFor(() => expect(choices()).toHaveLength(21))
    expect(main.api.lookUp).toHaveBeenCalledOnce()
  })

  it("keeps the one of the match while it searches again", async () => {
    const main = await openCovers()
    main.api.findCovers
      .mockRejectedValueOnce(new Error("No answer."))
      .mockRejectedValueOnce(new Error("No answer."))
    await startFromMenu(main, /^Look up details/)
    await main.user.click(
      await within(dialog()).findByRole("radio", { name: /from Google$/ }),
    )
    main.api.findCovers.mockReturnValue(new Promise(() => {}))
    await main.user.click(screen.getByRole("button", { name: "Try again" }))
    await waitFor(() => expect(main.api.findCovers).toHaveBeenCalledTimes(4))
    await act(async () => {})

    expect(choice(/from Google$/)).toBeChecked()
  })

  it("shows the details when no site has an answer", async () => {
    const main = await open()
    main.api.lookUp.mockResolvedValue([{ ...FOUND, cover: null }])
    main.api.findCovers.mockRejectedValue(new Error("No answer."))
    await startFromMenu(main, /^Look up details/)

    expect(await screen.findByText("Emma (Annotated)")).toBeVisible()
    expect(await screen.findByText("No answer.")).toBeVisible()
  })
})

describe("Filling in several books", () => {
  it("asks only for those that miss something, and says what came of it", async () => {
    const main = await open()
    main.api.fillIn.mockResolvedValue({
      filledIn: 1,
      notFound: ["X"],
      failed: [],
      isCutOff: false,
    })
    await main.user.click(book("Emma"))
    await main.user.keyboard("{Meta>}a{/Meta}")
    await startFromMenu(main, /^Fill in missing details/)

    expect(main.api.fillIn).toHaveBeenCalledExactlyOnceWith([1])
    expect(
      await screen.findByText("Filled in the details of 1 book"),
    ).toBeVisible()
    expect(screen.getByText("Nothing new found for “X”.")).toBeVisible()
  })

  it("can be stopped beside its progress, and leaves Sync free", async () => {
    const main = await open({
      books: [{ ...EMMA, state: "missing" }, DUNE],
      kindle: {
        ...makeShelf().kindle,
        folder: "/Volumes/Kindle",
        isConnected: true,
      },
    })
    act(() => main.tellActivity({ task: "fillIn", done: 0, total: 2 }))
    expect(screen.getByRole("status")).toHaveTextContent(
      "Filling in details, 1 of 2",
    )
    await main.user.click(screen.getByRole("button", { name: "Stop" }))
    expect(main.api.stop).toHaveBeenCalledExactlyOnceWith("fillIn")

    await main.user.click(screen.getByRole("button", { name: /^Sync 1 book/ }))
    expect(main.api.sync).toHaveBeenCalledOnce()
  })
})
