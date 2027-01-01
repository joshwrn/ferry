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
  cover: new Uint8Array([1]),
}

const open = async (parts: Partial<Shelf> = {}) => {
  const main = await openApp(makeShelf({ books: [EMMA, DUNE], ...parts }))
  main.api.lookUp.mockResolvedValue(FOUND)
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

    expect(main.api.lookUp).toHaveBeenCalledExactlyOnceWith(1)
    for (const name of ["series", "description", "year", "language"])
      expect(box(name)).toBeChecked()
    for (const name of ["title", "publisher"])
      expect(box(name)).not.toBeChecked()
    // These two are the same.
    expect(within(dialog()).queryByText("Authors")).toBeNull()
    expect(within(dialog()).queryByText("Tags")).toBeNull()
  })

  it("puts what is ticked in the form, and Save writes it", async () => {
    const main = await open()
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    await main.user.click(box("title"))
    for (const name of ["series", "language"]) await main.user.click(box(name))
    await main.user.click(
      within(dialog()).getByRole("button", { name: /^Use/ }),
    )

    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull())
    expect(main.api.updateBook).not.toHaveBeenCalled()
    expect(screen.getByRole("textbox", { name: "Year" })).toHaveValue("2018")
    await main.user.click(screen.getByRole("button", { name: /^Save/ }))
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

  it("saves what was typed first, and does not search when that fails", async () => {
    const main = await open()
    await main.user.dblClick(book("Emma"))
    main.api.updateBook.mockRejectedValueOnce(new Error("The disk is full."))
    await main.user.type(screen.getByRole("textbox", { name: "Title" }), "!")
    await main.user.click(screen.getByRole("button", { name: /^Look up/ }))

    expect(await screen.findByRole("alert")).toHaveTextContent("full")
    expect(main.api.lookUp).not.toHaveBeenCalled()

    await main.user.click(screen.getByRole("button", { name: /^Look up/ }))
    await waitFor(() => expect(main.api.lookUp).toHaveBeenCalledOnce())
  })

  it.each<[string, FoundDetails | null, RegExp]>([
    ["nothing is found", null, /^Nothing found/],
    [
      "nothing is new",
      { details: EMMA.details, cover: null },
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
    main.api.lookUp.mockResolvedValueOnce({
      ...FOUND,
      details: { ...FOUND.details, title: "It", authors: ["Stephen King"] },
    })
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("It")
    expect(within(dialog()).queryByRole("radio")).toBeNull()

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
    main.api.findCovers.mockResolvedValue(COVERS)
    return main
  }

  it("does not wait for the details, and puts the large picture in the form", async () => {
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
    await main.user.click(await screen.findByRole("button", { name: /^Save/ }))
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
    main.api.findCovers.mockReturnValue(covers.promise)
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    expect(within(dialog()).queryByRole("radio")).toBeNull()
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

  it("shows every cover, and the one that calibre found last", async () => {
    const main = await openCovers()
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")

    // With the one that the book has.
    await waitFor(() => expect(choices()).toHaveLength(22))
    expect(choices().at(-1)).toHaveAccessibleName("Cover 21, from calibre")
  })

  it("does not search for a book that can have no other cover", async () => {
    const main = await open({ books: [{ ...EMMA, coverType: null }] })
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")

    expect(main.api.findCovers).not.toHaveBeenCalled()
    expect(within(dialog()).queryByRole("radio")).toBeNull()
  })

  it("is saved when the user leaves a book that had no author", async () => {
    const main = await open({
      books: [makeBook(1, "Emma", { description: "x" }), DUNE],
    })
    main.api.findCovers.mockResolvedValue(COVERS)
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
    main.api.findCovers.mockRejectedValueOnce(new Error("No answer."))
    main.api.lookUp.mockResolvedValue({ ...FOUND, cover: null })
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")
    await main.user.click(
      await screen.findByRole("button", { name: "Try again" }),
    )

    await waitFor(() => expect(choices()).toHaveLength(21))
    expect(main.api.lookUp).toHaveBeenCalledOnce()
  })

  it("keeps the one that calibre found while it searches again", async () => {
    const main = await openCovers()
    main.api.findCovers.mockRejectedValueOnce(new Error("No answer."))
    await startFromMenu(main, /^Look up details/)
    await main.user.click(
      await within(dialog()).findByRole("radio", { name: /from calibre$/ }),
    )
    main.api.findCovers.mockReturnValue(new Promise(() => {}))
    await main.user.click(screen.getByRole("button", { name: "Try again" }))
    await waitFor(() => expect(main.api.findCovers).toHaveBeenCalledTimes(2))
    await act(async () => {})

    expect(choice(/from calibre$/)).toBeChecked()
  })

  it("shows the details when no site has an answer", async () => {
    const main = await open()
    main.api.lookUp.mockResolvedValue({ ...FOUND, cover: null })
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
