import {
  act,
  createEvent,
  fireEvent,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import type { Book, Details, Shelf } from "@shared/domain"

import { fitCover } from "@/lib/fit-cover"
import { makeBook, makeShelf } from "@/test/fake-api"
import { book, openApp, selected, titles } from "@/test/open-app"

vi.mock(import("@/lib/fit-cover"), async (original) => ({
  ...(await original()),
  // jsdom can decode no picture.
  fitCover: vi.fn(async (_file, type) => `data:${type};base64,AAEC`),
}))

const DUNE = makeBook(1, "Dune", {
  authors: ["Frank Herbert"],
  series: { name: "Dune", number: 1 },
  description: "<p>Sand &amp; <b>spice</b></p>",
  publisher: "Ace",
  year: "1965",
  language: "en",
  tags: ["Desert"],
  isbn: "9780441172719",
})
const EMMA = makeBook(2, "Emma", { authors: ["Jane Austen"] })

const CONNECTED = {
  ...makeShelf().kindle,
  folder: "/Volumes/Kindle",
  isConnected: true,
}

const shelfWith = (...books: Book[]): Shelf =>
  makeShelf({ kindle: CONNECTED, books })

/** Opens the page on two books, with a main that saves as the real one does. */
const open = async (shelf = shelfWith(DUNE, EMMA)) => {
  const main = await openApp(shelf)
  let { books } = shelf
  const change = (id: number, details: Partial<Details>): void => {
    books = books.map((one) =>
      one.id === id
        ? {
            ...one,
            name: details.title?.trim() ?? one.name,
            details: { ...one.details, ...details },
          }
        : one,
    )
    main.changeShelf({ ...shelf, books })
  }
  main.api.updateBook.mockImplementation(async (id, { details }) =>
    change(id, {
      ...details,
      ...(details.publisher && { publisher: details.publisher.trim() }),
    }),
  )
  return { ...main, change }
}

const panel = (): HTMLElement =>
  screen.getByRole("complementary", { name: "Details" })
const field = (name: string): HTMLElement =>
  within(panel()).getByRole("textbox", { name })
const button = (name: RegExp | string): HTMLElement | null =>
  within(panel()).queryByRole("button", { name })
const press = async (
  user: Awaited<ReturnType<typeof open>>["user"],
  name: RegExp,
): Promise<void> => user.click(screen.getByRole("button", { name }))

/** Whether the window asks before it closes. */
const isHeld = (): boolean =>
  !fireEvent(window, createEvent("beforeunload", window, { cancelable: true }))

const openDetails = async (name = "Dune", shelf?: Shelf) => {
  const main = await open(shelf)
  await main.user.click(book(name))
  return main
}

beforeEach(() => {
  localStorage.clear()
})

describe("The panel", () => {
  it.each(["{Enter}", "{Meta>}i{/Meta}"])(
    "opens with %s, and takes the keyboard",
    async (keys) => {
      const { user } = await open()
      act(() => book("Dune").focus())
      await user.keyboard("{ArrowLeft}{ArrowRight}")
      expect(selected()).toEqual(["Dune"])
      expect(screen.queryByRole("complementary")).toBeNull()
      await user.keyboard(keys)

      expect(field("Title")).toHaveFocus()
      expect(field("Title")).toHaveValue("Dune")
    },
  )

  it.each(["{Escape}", "{Meta>}i{/Meta}"])(
    "closes with %s, and gives the keyboard back to the book",
    async (keys) => {
      const { user } = await openDetails()
      await user.keyboard(keys)
      expect(screen.queryByRole("complementary")).toBeNull()
      expect(book("Dune")).toHaveFocus()

      await user.keyboard("{ArrowLeft}")
      expect(selected()).toEqual(["Emma"])
    },
  )

  it("opens with one click, and leaves the keyboard on the book", async () => {
    const { user } = await open()
    await user.click(book("Dune"))
    expect(field("Title")).toHaveValue("Dune")
    expect(field("Title")).not.toHaveFocus()

    act(() => book("Dune").focus())
    await user.keyboard("{ArrowLeft}")
    expect(field("Title")).toHaveValue("Emma")
    expect(book("Emma")).toHaveFocus()
  })

  it.each(["Meta", "Shift"])(
    "stays closed for a click with %s, which selects several",
    async (key) => {
      const { user } = await open()
      await user.keyboard(`{${key}>}`)
      await user.click(book("Dune"))
      expect(selected()).toEqual(["Dune"])
      expect(screen.queryByRole("complementary")).toBeNull()
    },
  )

  it("ignores the second click of a double click, which can hit another book", async () => {
    await open()
    fireEvent.click(book("Dune"), { detail: 1 })
    fireEvent.click(book("Emma"), { detail: 2 })
    fireEvent.click(screen.getByRole("listbox"), { detail: 2 })
    expect(selected()).toEqual(["Dune"])
    expect(field("Title")).toHaveValue("Dune")
  })

  describe("while it slides", () => {
    // jsdom has no animations.
    const slide = (): { end: () => Promise<void> } => {
      const { promise, resolve } = Promise.withResolvers<void>()
      const slider = panel().parentElement
      Element.prototype.getAnimations = function () {
        return this === slider
          ? [
              {
                finished: promise,
                transitionProperty: "--panel-shown",
              } as unknown as Animation,
            ]
          : []
      }
      return { end: async () => act(async () => resolve()) }
    }
    afterEach(() => {
      Reflect.deleteProperty(Element.prototype, "getAnimations")
    })
    const widthOfBooks = (): string | undefined =>
      screen.getByRole("listbox").parentElement?.style.width

    it("stays until it is out, and is out of reach", async () => {
      const { user } = await openDetails()
      const details = panel()
      const { end } = slide()
      await user.keyboard("{Meta>}i{/Meta}")
      expect(details).toBeInTheDocument()
      expect(details.parentElement).toHaveAttribute("inert")
      expect(widthOfBooks()).not.toBe("")

      await user.keyboard("{Meta>}i{/Meta}")
      expect(details.parentElement).not.toHaveAttribute("inert")
      await user.keyboard("{Meta>}i{/Meta}")
      await end()
      expect(details).not.toBeInTheDocument()
      expect(widthOfBooks()).toBe("")
    })

    it("has saved the edit already, once, and a Sync waits for that", async () => {
      const { api, user } = await openDetails(
        "Dune",
        shelfWith({ ...DUNE, state: "missing" }, EMMA),
      )
      await user.type(field("Title"), " II")
      const { end } = slide()
      await user.keyboard("{Meta>}i{/Meta}")
      expect(api.updateBook).toHaveBeenCalledOnce()
      await user.keyboard("{Meta>}{Shift>}s{/Shift}{/Meta}")
      await end()
      await waitFor(() => expect(api.sync).toHaveBeenCalledOnce())
      expect(api.updateBook).toHaveBeenCalledOnce()
    })

    it("starts with what was saved when it turns back", async () => {
      const { api, user } = await openDetails()
      await user.type(field("Title"), " II")
      slide()
      await user.keyboard("{Meta>}i{/Meta}")
      await user.keyboard("{Meta>}i{/Meta}")
      await waitFor(() => expect(field("Title")).toHaveValue("Dune II"))
      expect(button(/^Save/)).toBeNull()
      expect(api.updateBook).toHaveBeenCalledOnce()
    })
  })

  it("shows every detail as plain text", async () => {
    await openDetails()

    expect(field("Authors")).toHaveValue("Frank Herbert")
    expect(field("Number")).toHaveValue("1")
    expect(field("Description")).toHaveValue("Sand & spice")
    expect(field("Year")).toHaveValue("1965")
    expect(within(panel()).getByRole("combobox")).toHaveTextContent("English")
    expect(panel()).toHaveTextContent("9780441172719")
  })

  describe("with a long description", () => {
    afterEach(() => {
      vi.restoreAllMocks()
    })
    // jsdom lays nothing out.
    const layOut = (height: number): void => {
      vi.spyOn(
        HTMLTextAreaElement.prototype,
        "scrollHeight",
        "get",
      ).mockReturnValue(height)
    }
    const isCut = (): boolean => field("Description").style.maxHeight !== ""

    it("is measured again when the panel gets another width", async () => {
      const resized: (() => void)[] = []
      vi.stubGlobal(
        "ResizeObserver",
        class extends ResizeObserver {
          public constructor(callback: ResizeObserverCallback) {
            super(callback)
            resized.push(() => callback([], this))
          }
        },
      )
      layOut(600)
      await openDetails()
      expect(isCut()).toBe(true)
      layOut(20)
      act(() => resized.forEach((callback) => callback()))
      expect(isCut()).toBe(false)
      vi.unstubAllGlobals()
    })

    it("shows the start of it, and the rest when asked", async () => {
      layOut(600)
      const { user } = await openDetails()
      expect(isCut()).toBe(true)

      await press(user, /^Read more$/)
      expect(isCut()).toBe(false)
      expect(field("Description")).not.toHaveFocus()
      const scroll = vi.spyOn(Element.prototype, "scrollIntoView")
      await press(user, /^Show less$/)
      expect(isCut()).toBe(true)
      expect(scroll.mock.contexts).toEqual([screen.getByText("Description")])
    })

    it("leaves the keyboard in the panel when it gets short again", async () => {
      layOut(20)
      const { user } = await openDetails()
      layOut(600)
      await user.type(field("Description"), "!")
      await press(user, /^Show less$/)
      layOut(20)
      await user.keyboard("{Escape}")
      expect(button("Read more")).toBeNull()

      await user.keyboard("{Escape}")
      expect(screen.queryByRole("complementary")).toBeNull()
    })

    it("shows all of it to who edits it, and does not take it back under the next click", async () => {
      layOut(600)
      const { user } = await openDetails()
      await user.click(field("Description"))
      expect(isCut()).toBe(false)
      await user.click(field("Publisher"))
      expect(isCut()).toBe(false)

      await user.click(book("Emma"))
      expect(isCut()).toBe(true)
    })

    it("is not cut for two more lines", async () => {
      layOut(170)
      await openDetails()
      expect(isCut()).toBe(false)
      expect(button("Read more")).toBeNull()
    })
  })

  it("is as wide as the user makes it, also the next time", async () => {
    const { user } = await openDetails()
    const edge = (): HTMLElement =>
      screen.getByRole("separator", { name: "Width of the details" })
    const width = (): string | null => edge().getAttribute("aria-valuenow")
    act(() => edge().focus())
    await user.keyboard("{ArrowLeft}{ArrowLeft}")
    expect(width()).toBe("360")
    expect(
      panel().parentElement?.style.getPropertyValue("--panel-width"),
    ).toContain("360px")

    await user.keyboard("{Meta>}i{/Meta}")
    await user.keyboard("{Meta>}i{/Meta}")
    expect(width()).toBe("360")
    act(() => edge().focus())
    await user.keyboard("{ArrowRight>20/}")
    expect(width()).toBe("280")
    await user.dblClick(edge())
    expect(width()).toBe("320")
  })

  it("follows the pointer that drags its edge, as far as it may go", async () => {
    await openDetails()
    const edge = screen.getByRole("separator", { name: "Width of the details" })
    const dragTo = (clientX: number): string | null => {
      fireEvent.pointerMove(edge, { clientX })
      return edge.getAttribute("aria-valuenow")
    }
    expect(dragTo(500)).toBe("320")

    // jsdom has no pointer to hold on to.
    vi.spyOn(Element.prototype, "setPointerCapture").mockReturnValue()
    vi.spyOn(Element.prototype, "hasPointerCapture").mockReturnValue(true)
    fireEvent.pointerDown(edge, { button: 0, clientX: 700 })
    expect(dragTo(699)).toBe("321")
    expect(dragTo(520)).toBe("500")
    expect(dragTo(0)).toBe("640")
    expect(dragTo(window.innerWidth)).toBe("280")
    vi.restoreAllMocks()
  })

  it("follows the selection, and counts several books", async () => {
    const { user } = await openDetails()
    await user.click(book("Emma"))
    expect(field("Title")).toHaveValue("Emma")

    await user.keyboard("{Meta>}a{/Meta}")
    expect(panel()).toHaveTextContent("2 books")
    await user.keyboard("{Meta>}")
    await user.click(book("Dune"))
    await user.click(book("Emma"))
    expect(panel()).toHaveTextContent("Select a book")
  })

  it.each<[string, Partial<Book>]>([
    ["cannot be edited.", { lock: "This one cannot be edited." }],
    ["Add it to your Library", { state: "onlyOnKindle" }],
  ])("only shows a book that %s", async (text, parts) => {
    await openDetails("Dune", shelfWith({ ...DUNE, ...parts }, EMMA))

    expect(panel()).toHaveTextContent(text)
    expect(field("Title")).toHaveAttribute("readonly")
    expect(field("Description")).toHaveAttribute("readonly")
    expect(button("Change the cover")).toBeNull()
    expect(field("Language")).toHaveValue("English")
    expect(within(panel()).queryByRole("combobox")).toBeNull()
  })

  it("stays with a book that is added to the Library", async () => {
    const onKindle: Book = { ...DUNE, state: "onlyOnKindle" }
    const { api, user, changeShelf } = await openDetails(
      "Dune",
      shelfWith(onKindle, EMMA),
    )
    api.addFromKindle.mockImplementationOnce(async () => {
      changeShelf(shelfWith({ ...DUNE, id: 3, state: "synced" }, EMMA))
      return {
        added: 1,
        alreadyThere: 0,
        unreadable: [],
        unsupported: [],
        needCalibre: [],
      }
    })
    await user.click(button("Add to Library") as HTMLElement)

    await waitFor(() => expect(field("Title")).not.toHaveAttribute("readonly"))
    expect(selected()).toEqual(["Dune"])
  })

  it("says what is wrong with a book that cannot be read", async () => {
    await openDetails(
      "Dune",
      shelfWith({ ...DUNE, state: "unreadable", problem: "It is damaged." }),
    )

    expect(panel()).toHaveTextContent("It is damaged.")
    expect(within(panel()).queryByRole("textbox")).toBeNull()
  })
})

describe("An edit", () => {
  it("sends only what has changed", async () => {
    const { api, user } = await openDetails()
    expect(button(/^Save/)).toBeNull()
    await user.clear(field("Publisher"))
    await user.type(field("Publisher"), "Penguin ")
    await user.clear(field("Number"))
    expect(api.updateBook).not.toHaveBeenCalled()
    await user.click(button(/^Save/) as HTMLElement)

    expect(api.updateBook).toHaveBeenCalledExactlyOnceWith(1, {
      details: { publisher: "Penguin ", series: { name: "Dune", number: 1 } },
      cover: null,
    })
    // Main has taken the space away, and that is no new change.
    await waitFor(() => expect(button(/^Save/)).toBeNull())
    expect(field("Publisher")).toHaveValue("Penguin")
    expect(field("Number")).toHaveValue("1")
  })

  it("is saved by Enter, and in the description only with ⌘", async () => {
    const { api, user } = await openDetails()
    await user.type(field("Title"), " II{Enter}")
    await waitFor(() => expect(api.updateBook).toHaveBeenCalledTimes(1))

    await user.type(field("Description"), "{Enter}<More>")
    expect(api.updateBook).toHaveBeenCalledTimes(1)
    await user.keyboard("{Meta>}{Enter}{/Meta}")
    await waitFor(() => expect(api.updateBook).toHaveBeenCalledTimes(2))
    expect(api.updateBook.mock.lastCall?.[1].details).toEqual({
      description: "<p>Sand &amp; spice<br>&lt;More&gt;</p>",
    })
  })

  it("keeps a title that is pasted with line breaks on one line", async () => {
    const { user } = await openDetails()
    await user.clear(field("Title"))
    await user.paste("Dune\n  Messiah")
    expect(field("Title")).toHaveValue("Dune Messiah")
  })

  it("keeps the caret after what is pasted", async () => {
    const { user } = await openDetails()
    const title = field("Title") as HTMLTextAreaElement
    await user.click(title)
    title.setSelectionRange(2, 2)
    await user.paste("a\nb")
    await user.keyboard("c")
    expect(title).toHaveValue("Dua bcne")
  })

  it("is saved from a command that cannot be done now", async () => {
    const { api, user } = await openDetails()
    await user.type(field("Title"), " II")
    const send = button("Send to Kindle") as HTMLElement
    expect(send).toHaveAttribute("aria-disabled", "true")
    act(() => send.focus())
    await user.keyboard("{Meta>}{Enter}{/Meta}")
    expect(api.updateBook).toHaveBeenCalledOnce()
  })

  it("is dropped by Escape on a book too, which saves nothing", async () => {
    const { api, user } = await openDetails()
    await user.type(field("Title"), " II")
    act(() => book("Dune").focus())
    await user.keyboard("{Escape}")
    expect(field("Title")).toHaveValue("Dune")

    await user.keyboard("{Escape}")
    expect(screen.queryByRole("complementary")).toBeNull()
    expect(api.updateBook).not.toHaveBeenCalled()
  })

  it("is dropped by Escape, and a second one closes the panel", async () => {
    const { api, user } = await openDetails()
    await user.type(field("Title"), " II{Escape}")
    expect(field("Title")).toHaveValue("Dune")

    await user.keyboard("{Escape}")
    expect(screen.queryByRole("complementary")).toBeNull()
    expect(api.updateBook).not.toHaveBeenCalled()
  })

  it("needs a title, an author, and a year of four digits", async () => {
    const { api, user } = await openDetails()
    await user.clear(field("Title"))
    await user.clear(field("Authors"))
    await user.type(field("Year"), "0")
    await user.type(field("Number"), "x")
    await user.click(button(/^Save/) as HTMLElement)

    for (const name of ["Title", "Authors", "Year", "Number"])
      expect(field(name)).toHaveAttribute("aria-invalid", "true")
    expect(api.updateBook).not.toHaveBeenCalled()
  })

  it("leaves the keyboard in the panel when its buttons go", async () => {
    const { user } = await openDetails()
    await user.type(field("Publisher"), "!")
    await user.click(button(/^Save/) as HTMLElement)
    await waitFor(() => expect(button(/^Save/)).toBeNull())
    expect(panel()).toContainElement(document.activeElement as HTMLElement)

    await user.keyboard("{Escape}")
    expect(screen.queryByRole("complementary")).toBeNull()
  })

  it("keeps the book on the screen when it gets another place", async () => {
    const { user } = await openDetails()
    const scroll = vi.spyOn(Element.prototype, "scrollIntoView")
    await user.clear(field("Authors"))
    await user.type(field("Authors"), "Aaron A{Enter}")

    await waitFor(() => expect(titles()).toEqual(["Dune", "Emma"]))
    expect(scroll.mock.contexts).toContain(book("Dune"))
    scroll.mockRestore()
  })

  it("keeps what was typed when it cannot be saved", async () => {
    const { api, user } = await openDetails()
    api.updateBook.mockRejectedValueOnce(new Error("The disk is full."))
    await user.type(field("Title"), " II{Enter}")

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "The disk is full.",
    )
    expect(field("Title")).toHaveValue("Dune II")
  })

  it("keeps what is typed while it is saved, and what comes from outside", async () => {
    const { api, user, change } = await openDetails()
    const disk = Promise.withResolvers<void>()
    api.updateBook.mockImplementationOnce(async () => {
      await disk.promise
      change(1, { title: "Dune II", publisher: "Penguin" })
    })
    await user.type(field("Title"), " II{Enter}")
    await user.type(field("Tags"), ", Sand")
    await act(async () => disk.resolve())

    await waitFor(() => expect(field("Publisher")).toHaveValue("Penguin"))
    expect(field("Title")).toHaveValue("Dune II")
    expect(field("Tags")).toHaveValue("Desert, Sand")
    expect(button(/^Save/)).toBeVisible()
  })

  it("holds the window open", async () => {
    const { user } = await openDetails()
    expect(isHeld()).toBe(false)
    await user.type(field("Title"), "!")
    expect(isHeld()).toBe(true)
  })

  it("can no longer be dropped while it is saved", async () => {
    const { api, user } = await openDetails()
    const disk = Promise.withResolvers<void>()
    api.updateBook.mockReturnValueOnce(disk.promise)
    await user.type(field("Title"), " II{Enter}{Escape}")

    expect(await screen.findByRole("button", { name: "Revert" })).toBeDisabled()
    expect(field("Title")).toHaveValue("Dune II")
    await user.keyboard("{Enter}")
    expect(api.updateBook).toHaveBeenCalledOnce()
    await act(async () => disk.resolve())
  })
})

describe("Leaving a book", () => {
  it("saves it", async () => {
    const { api, user } = await openDetails()
    await user.type(field("Title"), " II")
    await user.click(book("Emma"))

    expect(field("Title")).toHaveValue("Emma")
    expect(api.updateBook).toHaveBeenCalledExactlyOnceWith(1, {
      details: { title: "Dune II" },
      cover: null,
    })
  })

  it("saves it when the panel closes", async () => {
    const { api, user } = await openDetails()
    await user.type(field("Title"), " II")
    await press(user, /^Edit details/)

    expect(api.updateBook).toHaveBeenCalledOnce()
  })

  const notSaved = (name: string): Promise<HTMLElement> =>
    screen.findByText(`“${name}” was not saved`)

  it("keeps what could not be saved, and shows it on request", async () => {
    const { api, user } = await openDetails()
    api.updateBook.mockRejectedValueOnce(new Error("The disk is full."))
    await user.type(field("Title"), " II")
    await user.click(book("Emma"))
    expect(await notSaved("Dune")).toBeVisible()
    expect(selected()).toEqual(["Emma"])
    expect(isHeld()).toBe(true)

    await press(user, /^Show$/)
    expect(selected()).toEqual(["Dune"])
    expect(field("Title")).toHaveValue("Dune II")
    expect(field("Title")).toHaveFocus()
    expect(await within(panel()).findByRole("alert")).toHaveTextContent(
      "The disk is full.",
    )

    await user.keyboard("{Enter}")
    await waitFor(() => expect(button(/^Save/)).toBeNull())
    expect(isHeld()).toBe(false)
  })

  it("keeps a field that is not right, also out of a search", async () => {
    const { api, user } = await openDetails()
    await user.clear(field("Title"))
    await user.keyboard("{Meta>}f{/Meta}emma")
    await notSaved("Dune")
    expect(titles()).toEqual(["Emma"])

    await press(user, /^Show$/)
    expect(selected()).toEqual(["Dune"])
    await waitFor(() =>
      expect(field("Title")).toHaveAttribute("aria-invalid", "true"),
    )
    expect(api.updateBook).not.toHaveBeenCalled()
  })

  it("keeps two books apart that cannot be saved", async () => {
    const { api, user } = await openDetails()
    api.updateBook.mockRejectedValue(new Error("The disk is full."))
    await user.type(field("Title"), " II")
    await user.click(book("Emma"))
    await user.type(field("Title"), "!")
    await user.click(book("Dune"))
    await waitFor(() => expect(field("Title")).toHaveValue("Dune II"))
    await user.click(book("Emma"))
    await waitFor(() => expect(field("Title")).toHaveValue("Emma!"))

    const { length } = api.updateBook.mock.calls
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)))
    expect(selected()).toEqual(["Emma"])
    expect(api.updateBook).toHaveBeenCalledTimes(length)
  })

  it("puts nothing old over what was typed since", async () => {
    const { api, user } = await openDetails()
    const disk = Promise.withResolvers<void>()
    api.updateBook.mockReturnValueOnce(disk.promise)
    await user.type(field("Title"), " II")
    await user.type(field("Year"), "{Backspace}6")
    await user.click(book("Emma"))
    await user.click(book("Dune"))
    await user.type(field("Title"), " III")
    expect(isHeld()).toBe(true)
    await act(async () => disk.reject(new Error("The disk is full.")))

    await waitFor(() => expect(field("Year")).toHaveValue("1966"))
    expect(field("Title")).toHaveValue("Dune III")
  })

  it("holds the window open until it is saved", async () => {
    const { api, user } = await openDetails()
    const disk = Promise.withResolvers<void>()
    api.updateBook.mockReturnValueOnce(disk.promise)
    await user.type(field("Title"), " II")
    await user.click(book("Emma"))
    expect(isHeld()).toBe(true)

    await act(async () => disk.resolve())
    expect(isHeld()).toBe(false)
  })

  it("keeps the edit while the Library is away", async () => {
    const shelf = shelfWith(DUNE, EMMA)
    const { api, user, changeShelf } = await openDetails("Dune", shelf)
    api.updateBook.mockRejectedValueOnce(new Error("The disk is gone."))
    await user.type(field("Title"), " II")
    act(() => changeShelf({ ...shelf, libraryProblem: "It is gone." }))
    expect(await notSaved("Dune")).toBeVisible()
    act(() => changeShelf(shelf))
    await screen.findByRole("option", { name: /^Dune/ })

    await press(user, /^Show$/)
    expect(field("Title")).toHaveValue("Dune II")
  })

  it("drops the changes of a book that goes to the Trash", async () => {
    const { api, user } = await openDetails()
    await user.type(field("Title"), " II")
    await user.click(button("Move to Trash") as HTMLElement)
    const dialog = await screen.findByRole("dialog")
    await user.click(
      within(dialog).getByRole("button", { name: "Move to Trash" }),
    )

    expect(api.trashBooks).toHaveBeenCalledWith([1])
    expect(api.updateBook).not.toHaveBeenCalled()
  })
})

describe("A Sync", () => {
  const missing = shelfWith({ ...DUNE, state: "missing" }, EMMA)

  it("saves the open book first", async () => {
    const { api, user } = await openDetails("Dune", missing)
    await user.type(field("Title"), " II")
    await press(user, /^Sync/)

    await waitFor(() => expect(api.sync).toHaveBeenCalledOnce())
    expect(api.updateBook.mock.invocationCallOrder[0]).toBeLessThan(
      api.sync.mock.invocationCallOrder[0] ?? 0,
    )
  })

  it("can be stopped while the book is still being saved", async () => {
    const { api, user } = await openDetails("Dune", missing)
    const disk = Promise.withResolvers<void>()
    api.updateBook.mockReturnValueOnce(disk.promise)
    await user.type(field("Title"), " II")
    await press(user, /^Sync/)
    await press(user, /^Stop$/)
    await act(async () => disk.resolve())

    expect(await screen.findByRole("button", { name: /^Sync/ })).toBeVisible()
    expect(api.sync).not.toHaveBeenCalled()
  })

  it.each([/^Sync/, /^Send to Kindle/])(
    "sends nothing when that fails (%s)",
    async (name) => {
      const { api, user } = await openDetails("Dune", missing)
      api.updateBook.mockRejectedValueOnce(new Error("The disk is full."))
      await user.type(field("Title"), " II")
      await press(user, name)

      expect(await screen.findByRole("alert")).toBeVisible()
      expect(api.sync).not.toHaveBeenCalled()
      expect(api.sendToKindle).not.toHaveBeenCalled()
    },
  )
})

describe("Opening a book in another app", () => {
  it("saves it first", async () => {
    const { api, user } = await openDetails()
    const disk = Promise.withResolvers<void>()
    api.updateBook.mockReturnValueOnce(disk.promise)
    await user.type(field("Title"), " II")
    await user.click(button("Open in default app") as HTMLElement)
    expect(api.updateBook).toHaveBeenCalledOnce()
    expect(api.openBook).not.toHaveBeenCalled()

    await act(async () => disk.resolve())
    await waitFor(() => expect(api.openBook).toHaveBeenCalledWith(1))
  })

  it("waits for the save of a panel that was just closed", async () => {
    const { api, user } = await openDetails()
    const disk = Promise.withResolvers<void>()
    api.updateBook.mockReturnValueOnce(disk.promise)
    await user.type(field("Title"), " II")
    await user.keyboard("{Meta>}i{/Meta}")
    fireEvent.contextMenu(book("Dune"))
    await user.click(
      await screen.findByRole("menuitem", { name: "Open in default app" }),
    )
    expect(api.updateBook).toHaveBeenCalledOnce()
    expect(api.openBook).not.toHaveBeenCalled()

    await act(async () => disk.resolve())
    await waitFor(() => expect(api.openBook).toHaveBeenCalledWith(1))
  })

  it("does not open it when that fails", async () => {
    const { api, user } = await openDetails()
    api.updateBook.mockRejectedValueOnce(new Error("The disk is full."))
    await user.type(field("Title"), " II")
    await user.click(button("Open in default app") as HTMLElement)

    expect(await screen.findByRole("alert")).toBeVisible()
    expect(api.openBook).not.toHaveBeenCalled()
  })
})

describe("Finding a book on Goodreads", () => {
  it("saves a new title first, because the search is for it", async () => {
    const { api, user } = await openDetails()
    const disk = Promise.withResolvers<void>()
    api.updateBook.mockReturnValueOnce(disk.promise)
    await user.type(field("Title"), " II")
    await user.click(button("Find on Goodreads") as HTMLElement)
    expect(api.updateBook).toHaveBeenCalledOnce()
    expect(api.findOnGoodreads).not.toHaveBeenCalled()

    await act(async () => disk.resolve())
    await waitFor(() => expect(api.findOnGoodreads).toHaveBeenCalledWith(1))
  })

  it("needs only the title, also of a book on a Kindle that is away", async () => {
    const shelf = shelfWith({ ...DUNE, state: "onlyOnKindle" })
    const { api, user } = await openDetails("Dune", {
      ...shelf,
      kindle: { ...shelf.kindle, isConnected: false },
    })
    await user.click(button("Find on Goodreads") as HTMLElement)

    await waitFor(() => expect(api.findOnGoodreads).toHaveBeenCalledWith(1))
  })

  it("says so when the browser does not open", async () => {
    const { api, user } = await openDetails()
    api.findOnGoodreads.mockRejectedValueOnce(
      new Error("macOS could not open your browser."),
    )
    await user.click(button("Find on Goodreads") as HTMLElement)

    expect(
      await screen.findByText("macOS could not open your browser."),
    ).toBeInTheDocument()
  })
})

describe("A new cover", () => {
  const PICTURE = new File(["x"], "cover.png", { type: "image/png" })
  const paste = (files: File[], text = ""): boolean => {
    const clipboardData = { files, getData: () => text }
    return !fireEvent.paste(document.activeElement ?? document.body, {
      clipboardData,
    })
  }

  it("is pasted, and sent in the type of the old one", async () => {
    const { api, user } = await openDetails(
      "Dune",
      shelfWith({ ...DUNE, coverType: "image/png" }),
    )
    expect(paste([PICTURE])).toBe(true)
    await user.click(await screen.findByRole("button", { name: /^Save/ }))

    expect(fitCover).toHaveBeenCalledWith(PICTURE, "image/png")
    expect(api.updateBook).toHaveBeenCalledWith(1, {
      details: {},
      cover: new Uint8Array([0, 1, 2]),
    })
    await waitFor(() => expect(button(/^Save/)).toBeNull())
  })

  it.each(["Sand", "Dune: Messiah"])(
    "is not what a paste with text in it is for: %s",
    async (text) => {
      await openDetails()
      expect(paste([PICTURE], text)).toBe(false)
    },
  )

  it("can come with its own address, as Safari copies it", async () => {
    await openDetails()
    expect(paste([PICTURE], "https://example.com/a.png")).toBe(true)
    expect(await screen.findByRole("button", { name: /^Save/ })).toBeVisible()
  })

  const PAGE = "https://example.com/book"
  const SMALL = "https://example.com/small.png"
  const LARGE = "https://example.com/large.png"

  const dropFromWebsite = (address: string, html = ""): void => {
    const data: Record<string, string> = { URL: address, "text/html": html }
    const dataTransfer = {
      types: ["text/uri-list", "text/html"],
      files: [],
      getData: (type: string) => data[type] ?? "",
    }
    const cover = button("Change the cover") as HTMLElement
    // Chromium drops only on what has taken the drag.
    expect(fireEvent.dragOver(cover, { dataTransfer })).toBe(false)
    fireEvent.drop(cover, { dataTransfer })
  }

  /** Makes the next download wait, and gives what ends it. */
  const holdDownload = (api: Awaited<ReturnType<typeof open>>["api"]) => {
    const website = Promise.withResolvers<Uint8Array>()
    api.downloadPicture.mockReturnValueOnce(website.promise)
    return {
      arrive: () => act(async () => website.resolve(new Uint8Array([7]))),
      fail: () => act(async () => website.reject(new Error("No."))),
    }
  }

  it("is downloaded when it comes from a website", async () => {
    const { api } = await openDetails()
    const website = holdDownload(api)
    dropFromWebsite(LARGE, `<img src="${SMALL}" srcset="${LARGE} 600w">`)
    expect(await screen.findByText("Downloading…")).toBeVisible()

    await website.arrive()
    expect(await screen.findByRole("button", { name: /^Save/ })).toBeVisible()
    expect(screen.queryByText("Downloading…")).toBeNull()
    expect(vi.mocked(fitCover).mock.lastCall?.[0].size).toBe(1)
    expect(api.downloadPicture).toHaveBeenCalledExactlyOnceWith(LARGE)
  })

  it("is the picture in a link, and not where the link goes", async () => {
    const { api } = await openDetails()
    api.downloadPicture.mockRejectedValueOnce(new Error("A page."))
    dropFromWebsite(PAGE, `<img src="${SMALL}">`)

    expect(await screen.findByRole("button", { name: /^Save/ })).toBeVisible()
    expect(api.downloadPicture.mock.calls).toEqual([[PAGE], [SMALL]])
    expect(screen.queryByRole("alert")).toBeNull()
  })

  it("says what to do when the website does not give it", async () => {
    const { api } = await openDetails()
    api.downloadPicture.mockRejectedValue(new Error("No."))
    dropFromWebsite(LARGE, '<img src="/half-an-address.png">')

    expect(await screen.findByRole("alert")).toHaveTextContent(/save it first/)
    expect(api.downloadPicture).toHaveBeenCalledOnce()
  })

  it("holds the window open while it is downloaded", async () => {
    const { api } = await openDetails()
    const website = holdDownload(api)
    dropFromWebsite(LARGE)
    await waitFor(() => expect(isHeld()).toBe(true))
    await website.fail()
    await waitFor(() => expect(isHeld()).toBe(false))
  })

  it("is forgotten by Escape while it is downloaded", async () => {
    const { api, user } = await openDetails()
    const website = holdDownload(api)
    dropFromWebsite(LARGE)
    await screen.findByText("Downloading…")
    await user.keyboard("{Escape}")
    expect(screen.queryByText("Downloading…")).toBeNull()
    expect(panel()).toBeVisible()

    await website.arrive()
    expect(button(/^Save/)).toBeNull()
  })

  it("does not take the place of a later one, also after leaving", async () => {
    const { api, user } = await openDetails()
    const website = holdDownload(api)
    dropFromWebsite(LARGE)
    await user.click(book("Emma"))
    await user.click(book("Dune"))
    paste([PICTURE])
    await user.click(await screen.findByRole("button", { name: /^Save/ }))
    await website.arrive()

    expect(api.updateBook).toHaveBeenCalledExactlyOnceWith(1, {
      details: {},
      cover: new Uint8Array([0, 1, 2]),
    })
  })

  it("says so when it does not come after the user has left", async () => {
    const { api, user } = await openDetails()
    const website = holdDownload(api)
    dropFromWebsite(LARGE)
    await user.click(book("Emma"))
    await website.fail()

    expect(
      await screen.findByText("“Dune” did not get its new cover"),
    ).toBeVisible()
    expect(api.updateBook).not.toHaveBeenCalled()
  })

  it("is dropped on the old one, and is no new book", async () => {
    const { api } = await openDetails()
    const dataTransfer = {
      types: ["Files"],
      files: [PICTURE],
      getData: () => "",
    }
    const cover = button("Change the cover") as HTMLElement
    // The pointer comes over the page first.
    fireEvent.dragOver(book("Dune"), { dataTransfer })
    expect(screen.getByText(/Drop to add/)).toBeVisible()
    fireEvent.dragOver(cover, { dataTransfer })
    expect(screen.queryByText(/Drop to add/)).toBeNull()
    fireEvent.drop(cover, { dataTransfer })

    expect(await screen.findByRole("button", { name: /^Save/ })).toBeVisible()
    expect(api.addDropped).not.toHaveBeenCalled()
  })

  it("is the last of two pictures, and not the one that took longest", async () => {
    const { user, api } = await openDetails()
    const large = Promise.withResolvers<string>()
    vi.mocked(fitCover).mockReturnValueOnce(large.promise)
    paste([new File(["x"], "large.png", { type: "image/png" })])
    paste([PICTURE])
    await screen.findByRole("button", { name: /^Save/ })
    await act(async () => large.resolve("data:image/jpeg;base64,CQkJ"))
    await user.click(button(/^Save/) as HTMLElement)

    expect(api.updateBook.mock.lastCall?.[1].cover).toEqual(
      new Uint8Array([0, 1, 2]),
    )
  })

  it("is saved when the user has left the book meanwhile", async () => {
    const { user, api } = await openDetails()
    const large = Promise.withResolvers<string>()
    vi.mocked(fitCover).mockReturnValueOnce(large.promise)
    paste([PICTURE])
    await user.click(book("Emma"))
    await act(async () => large.resolve("data:image/jpeg;base64,CQkJ"))

    await waitFor(() =>
      expect(api.updateBook).toHaveBeenCalledExactlyOnceWith(1, {
        details: {},
        cover: new Uint8Array([9, 9, 9]),
      }),
    )
  })

  it("says why a picture cannot be used", async () => {
    await openDetails()
    vi.mocked(fitCover).mockRejectedValueOnce(new Error("Not a picture."))
    paste([PICTURE])

    expect(await screen.findByRole("alert")).toHaveTextContent("Not a picture.")
    expect(button(/^Save/)).toBeNull()
  })
})
