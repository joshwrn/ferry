import { act, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"
import type { Book, FoundDetails, Shelf } from "@shared/domain"

import { fitCover } from "@/lib/fit-cover"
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
    for (const name of ["cover", "series", "description", "year", "language"])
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
    // It is under More, which was closed.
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

  it("shows the rest when the cover cannot be read", async () => {
    const main = await open()
    vi.mocked(fitCover).mockRejectedValueOnce(new Error("No picture."))
    await startFromMenu(main, /^Look up details/)
    await screen.findByText("Emma (Annotated)")

    expect(within(dialog()).queryByText("Cover")).toBeNull()
  })

  it("ends when it is closed, and searches anew the next time", async () => {
    const main = await open()
    main.api.lookUp.mockReturnValueOnce(new Promise(() => {}))
    await startFromMenu(main, /^Look up details/)
    expect(await screen.findByRole("status")).toHaveTextContent(/^Searching/)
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
