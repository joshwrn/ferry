import { act, fireEvent, screen, waitFor, within } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"
import type { BookState, KindleStatus, Shelf } from "@shared/domain"

import { formatSeen } from "@/lib/format-seen"
import { makeBook, makeReading, makeShelf } from "@/test/fake-api"
import { book, openApp, selected, titles } from "@/test/open-app"

const SHELF = makeShelf({
  books: [
    makeBook(1, "The Dispossessed", { authors: ["Ursula K. Le Guin"] }),
    makeBook(2, "Les Misérables", { authors: ["Victor Hugo"] }),
    makeBook(3, "Dune", {
      authors: ["Frank Herbert"],
      series: { name: "Dune", number: 1 },
      tags: ["Desert"],
    }),
  ],
})

const open = (shelf = SHELF) => openApp(shelf)

const drop = (types: string[], files: File[]): void => {
  const dataTransfer = { types, files, dropEffect: "none" }
  const page = screen.getByRole("contentinfo")
  fireEvent.dragOver(page, { dataTransfer })
  fireEvent.drop(page, { dataTransfer })
}

beforeEach(() => localStorage.clear())

describe("The first launch", () => {
  const noLibrary = makeShelf({ libraryFolder: null })

  it("makes the Library and copies the books of calibre", async () => {
    const { api, user } = await open(noLibrary)
    expect(screen.getByText("~/Books")).toBeVisible()

    await user.click(screen.getByRole("button", { name: "Create Library" }))

    expect(api.acceptFolder).toHaveBeenCalledOnce()
    expect(api.addFromCalibre).toHaveBeenCalledOnce()
  })

  it("copies nothing when the user does not want it", async () => {
    const { api, user } = await open(noLibrary)
    await user.click(screen.getByRole("checkbox"))
    await user.click(screen.getByRole("button", { name: "Create Library" }))

    expect(api.addFromCalibre).not.toHaveBeenCalled()
  })

  it("does not take a folder with a problem", async () => {
    const { api, user } = await open(noLibrary)
    api.chooseFolder.mockResolvedValue({
      path: "~/Calibre Library",
      problem: "This is calibre's own library.",
    })
    await user.click(screen.getByRole("button", { name: "Choose…" }))

    expect(screen.getByRole("alert")).toHaveTextContent(/calibre's own/)
    expect(
      screen.getByRole("button", { name: "Create Library" }),
    ).toBeDisabled()
  })
})

describe("The books", () => {
  it("are sorted by the last name of the author, and the choice is kept", async () => {
    const { user } = await open()
    expect(titles()).toEqual(["The Dispossessed", "Dune", "Les Misérables"])

    await user.click(screen.getByRole("button", { name: "Author" }))
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Recently added" }),
    )

    expect(titles()).toEqual(["Dune", "Les Misérables", "The Dispossessed"])
    expect(localStorage.getItem("sort")).toBe("added")
  })

  it.each([
    ["miserables", ["Les Misérables"]],
    ["GUIN disp", ["The Dispossessed"]],
    ["desert", ["Dune"]],
    ["nothing", []],
  ])("are found by %s", async (query, found) => {
    const { user } = await open()
    await user.keyboard("{Meta>}f{/Meta}")
    await user.keyboard(query)

    expect(titles()).toEqual(found)
    expect(screen.getByText(`${found.length} of 3 books`)).toBeVisible()

    await user.keyboard("{Escape}")
    expect(titles()).toHaveLength(3)
  })

  it("come in when main says that the shelf has changed", async () => {
    const { changeShelf } = await open(makeShelf())
    expect(screen.getByText("Drop your books here")).toBeVisible()

    act(() => changeShelf(SHELF))

    await waitFor(() => expect(titles()).toHaveLength(3))
    expect(book("Dune")).toHaveClass("animate-materialize")
  })

  it("show what main is busy with", async () => {
    const { tellActivity } = await open(makeShelf())
    await act(async () =>
      tellActivity({
        task: "add",
        done: 11,
        total: 94,
      }),
    )

    expect(screen.getByRole("status")).toHaveTextContent(
      "Adding books, 12 of 94",
    )
    expect(screen.queryByText("Drop your books here")).not.toBeInTheDocument()
  })
})

describe("The selection", () => {
  it("follows the clicks as in Finder", async () => {
    const { user } = await open()
    await user.click(book("The Dispossessed"))
    await user.keyboard("{Shift>}")
    await user.click(book("Les"))
    await user.keyboard("{/Shift}")
    expect(selected()).toHaveLength(3)
    expect(screen.getByText("3 selected")).toBeVisible()

    await user.keyboard("{Meta>}")
    await user.click(book("Dune"))
    await user.keyboard("{/Meta}")
    expect(selected()).toEqual(["The Dispossessed", "Les Misérables"])

    await user.click(book("Dune"))
    expect(selected()).toEqual(["Dune"])
  })

  it("follows the arrow keys", async () => {
    const { user } = await open()
    await user.click(book("The Dispossessed"))
    await user.keyboard("{ArrowRight}")
    expect(selected()).toEqual(["Dune"])
    expect(book("Dune")).toHaveFocus()

    await user.keyboard("{Shift>}{ArrowRight}{/Shift}")
    expect(selected()).toEqual(["Dune", "Les Misérables"])

    await user.keyboard("{Escape}{Escape}")
    expect(selected()).toEqual([])
  })

  it("goes to the next book when one is moved to the Trash", async () => {
    const { user } = await open()
    await user.click(book("Dune"))
    await user.keyboard("{Meta>}{Backspace}{/Meta}")
    await user.click(
      await screen.findByRole("button", { name: "Move to Trash" }),
    )

    await waitFor(() => expect(book("Les Misérables")).toHaveFocus())
    expect(selected()).toEqual(["Les Misérables"])
  })

  it("does not hold a book that the search hides", async () => {
    const { api, user } = await open()
    await user.click(book("The Dispossessed"))
    await user.keyboard("{Meta>}a{/Meta}")
    await user.type(screen.getByRole("searchbox"), "dune")
    fireEvent.contextMenu(book("Dune"))
    await user.click(
      await screen.findByRole("menuitem", { name: /^Move to Trash…/ }),
    )
    await user.click(screen.getByRole("button", { name: "Move to Trash" }))

    expect(api.trashBooks).toHaveBeenCalledWith([3])
  })

  it("moves to another book with a right-click on it", async () => {
    const { api, user } = await open()
    await user.click(book("Dune"))
    fireEvent.contextMenu(book("Les"))
    expect(selected()).toEqual(["Les Misérables"])

    await user.click(
      await screen.findByRole("menuitem", { name: "Show in Finder" }),
    )
    expect(api.showInFinder).toHaveBeenCalledWith(2)

    fireEvent.contextMenu(book("Les"))
    await user.click(
      await screen.findByRole("menuitem", { name: "Find on Goodreads" }),
    )
    expect(api.findOnGoodreads).toHaveBeenCalledExactlyOnceWith(2)

    fireEvent.contextMenu(book("Dune"))
    await user.click(
      await screen.findByRole("menuitem", { name: "Open in default app" }),
    )
    await waitFor(() => expect(api.openBook).toHaveBeenCalledExactlyOnceWith(3))
  })
})

describe("Moving to the Trash", () => {
  it("names the book first, and does nothing on Cancel", async () => {
    const { api, user } = await open()
    await user.click(book("Dune"))
    await user.keyboard("{Meta>}{Backspace}{/Meta}")
    const dialog = screen.getByRole("dialog")
    expect(dialog).toHaveTextContent("Move “Dune” to the Trash?")

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }))
    expect(api.trashBooks).not.toHaveBeenCalled()
  })
})

describe("Dropping files", () => {
  it("adds them, and says what was left out", async () => {
    const { api } = await open()
    api.addDropped.mockResolvedValue({
      added: 1,
      alreadyThere: 1,
      unreadable: ["bad.epub"],
      unsupported: ["paper.pdf"],
      needCalibre: ["old.mobi"],
    })
    const file = new File(["x"], "a.epub")
    await act(async () => drop(["Files"], [file]))

    expect(api.addDropped).toHaveBeenCalledWith([file])
    expect(await screen.findByText("Added 1 book")).toBeInTheDocument()
    expect(
      screen.getByText(
        "1 book already in your Library. Could not read “bad.epub”. Cannot add “paper.pdf”. Converting needs calibre on this Mac: “old.mobi”.",
      ),
    ).toBeInTheDocument()
  })

  it("ends a search, which could hide them", async () => {
    const { api, user } = await open()
    await user.type(screen.getByRole("searchbox"), "dune")
    expect(titles()).toEqual(["Dune"])
    api.addDropped.mockResolvedValue({
      added: 1,
      alreadyThere: 0,
      unreadable: [],
      unsupported: [],
      needCalibre: [],
    })
    await act(async () => drop(["Files"], [new File([], "a.epub")]))

    await waitFor(() => expect(titles()).toHaveLength(3))
  })

  it("passes over text that is dragged", async () => {
    const { api } = await open()
    await act(async () => drop(["text/plain"], []))

    expect(api.addDropped).not.toHaveBeenCalled()
  })
})

it("says where the Library was when its folder is gone", async () => {
  await open(makeShelf({ libraryProblem: "The folder is not there." }))

  expect(screen.getByText("Your Library cannot be opened")).toBeVisible()
  expect(screen.getByText("~/Books")).toBeVisible()
})

it.each([
  ["Library", "library"],
  ["Kindle", "kindle"],
] as const)(
  "says which folder cannot be the %s, in Settings",
  async (name, side) => {
    const { api, user } = await open()
    api.chooseFolder.mockResolvedValue({ path: "/", problem: "No." })
    await user.keyboard("{Meta>},{/Meta}")
    await user.click(
      screen.getByRole("button", { name: `Choose the ${name} folder` }),
    )

    expect(screen.getByRole("alert")).toHaveTextContent("No.")
    expect(api.chooseFolder).toHaveBeenCalledWith(side)
    expect(api.acceptFolder).not.toHaveBeenCalled()
  },
)

it("checks for updates from Settings, once at a time", async () => {
  const { api, user } = await open()
  const answer = Promise.withResolvers<void>()
  api.checkForUpdates.mockReturnValue(answer.promise)
  await user.keyboard("{Meta>},{/Meta}")
  expect(await screen.findByText("Ferry 1.2.3")).toBeVisible()
  expect(api.checkForUpdates).not.toHaveBeenCalled()

  const button = screen.getByRole("button", { name: "Check for Updates…" })
  await user.click(button)
  await user.click(button)
  expect(api.checkForUpdates).toHaveBeenCalledOnce()
  expect(button).toHaveFocus()

  answer.resolve()
  await waitFor(() => expect(button).not.toHaveAttribute("data-disabled"))
  expect(button).toHaveFocus()
})

describe("The Kindle", () => {
  const CONNECTED = {
    folder: "/Volumes/Kindle/ebooks",
    isConnected: true,
    problem: null,
    canEject: true,
    lastSeenAt: 1,
    freeSpace: 12_300_000_000,
    foundFolder: null,
  }
  const withStates = (
    kindle: Partial<KindleStatus> = {},
    states: BookState[] = ["missing", "changed", "synced", "onlyOnKindle"],
  ): Shelf =>
    makeShelf({
      kindle: { ...CONNECTED, ...kindle },
      books: states.map((state, index) => ({
        ...makeBook(index + 1, `Book ${index + 1}`),
        state,
      })),
    })
  const button = (name: RegExp): HTMLElement =>
    screen.getByRole("button", { name })
  const openMenu = async (name: string): Promise<void> => {
    fireEvent.contextMenu(book(name))
    await screen.findByRole("menu")
  }
  const item = (name: RegExp): HTMLElement | null =>
    screen.queryByRole("menuitem", { name })

  it("gets every book that it does not have, whatever is selected", async () => {
    const { api, user } = await open(withStates())
    await user.click(book("Book 3"))
    await user.click(button(/^Sync 2 books/))

    expect(api.sync).toHaveBeenCalledOnce()
  })

  it.each([
    [withStates({}, ["synced", "otherEdition"]), /^Up to date/],
    [withStates({ isConnected: false }), /^Sync 2 books/],
    [withStates({ problem: "No." }, ["unknown"]), /^Sync$/],
    [makeShelf({ books: [makeBook(1, "A")] }), /^Sync$/],
  ])(
    "leaves nothing to press when there is nothing to send",
    async (shelf, name) => {
      const { api, user } = await open(shelf)
      expect(button(name)).toHaveAttribute("aria-disabled", "true")
      await user.keyboard("{Meta>}{Shift>}S{/Shift}{/Meta}")

      expect(api.sync).not.toHaveBeenCalled()
    },
  )

  it("can be told to stop, and says when it went away", async () => {
    const { api, user, tellActivity } = await open(withStates())
    act(() => tellActivity({ task: "send", done: 1, total: 5 }))
    await user.click(button(/^Stop/))
    expect(api.stop).toHaveBeenCalledExactlyOnceWith("send")

    act(() => tellActivity(null))
    api.sync.mockResolvedValue({
      sent: 1,
      failed: [],
      isCutOff: true,
      hasOldCovers: true,
    })
    await user.click(button(/^Sync/))
    expect(await screen.findByText("The Kindle went away")).toBeInTheDocument()
  })

  it("says which books did not arrive", async () => {
    const { api, user } = await open(withStates())
    const failed = ["Dune", "Emma", "Persuasion", "Middlemarch"]
    api.sync.mockResolvedValue({
      sent: 1,
      failed,
      isCutOff: false,
      hasOldCovers: false,
    })
    await user.click(button(/^Sync/))

    expect(
      await screen.findByText("4 books could not be sent"),
    ).toBeInTheDocument()
    expect(
      screen.getByText("“Dune”, “Emma”, “Persuasion” and 1 more"),
    ).toBeInTheDocument()
  })

  it.each<[string, Partial<KindleStatus>]>([
    ["No Kindle yet", { folder: null, isConnected: false }],
    ["Kindle not connected", { isConnected: false, lastSeenAt: null }],
    [
      `Kindle last seen ${formatSeen(Date.now())}`,
      { isConnected: false, lastSeenAt: Date.now() },
    ],
    ["Kindle connected", { freeSpace: null }],
    ["Kindle cannot be read", { problem: "No." }],
    [
      "Kindle found",
      { folder: null, isConnected: false, foundFolder: "/Volumes/Kindle" },
    ],
  ])("is described as: %s", async (text, kindle) => {
    await open(withStates({ canEject: false, ...kindle }))

    const status = screen.getByRole("status")
    expect(status).toHaveTextContent(text)
    // There is nothing to open in Finder while the Kindle is away.
    expect(within(status).queryByRole("button", { name: text }) !== null).toBe(
      kindle.isConnected ?? true,
    )
  })

  it("can be told to stop from the first moment, with the same button", async () => {
    const { api, user, tellActivity } = await open(withStates())
    api.sync.mockReturnValue(new Promise(() => {}))
    const sync = button(/^Sync/)
    await user.dblClick(sync)
    expect(sync).toHaveTextContent("Stop")
    expect(api.sync).toHaveBeenCalledOnce()
    expect(api.stop).not.toHaveBeenCalled()

    act(() => tellActivity({ task: "send", done: 0, total: 2 }))
    await user.keyboard("{Enter}")
    expect(api.stop).toHaveBeenCalledOnce()
    expect(sync).toHaveTextContent("Stopping…")
    expect(sync).toHaveFocus()
  })

  it("has counts that show their books alone, and again all of them", async () => {
    const { user, changeShelf } = await open(withStates())
    expect(screen.getByText("4 books")).toBeVisible()

    await user.click(button(/^1 not on Kindle/))
    expect(titles()).toEqual(["Book 1"])
    await user.click(button(/^1 only on Kindle/))
    expect(titles()).toEqual(["Book 4"])
    await user.click(button(/^1 only on Kindle/))
    expect(titles()).toHaveLength(4)

    // The last book of a filter arrives on the Kindle.
    await user.click(button(/^1 not on Kindle/))
    act(() => changeShelf(withStates({}, ["synced", "synced"])))
    await waitFor(() => expect(titles()).toEqual(["Book 1", "Book 2"]))

    // A book that comes in later does not turn the filter on again.
    act(() => changeShelf(withStates({}, ["synced", "synced", "missing"])))
    await waitFor(() => expect(titles()).toHaveLength(3))
  })

  it("offers every book when a search finds nothing in a filter", async () => {
    const { user } = await open(withStates())
    await user.click(button(/^1 only on Kindle/))
    await user.type(screen.getByRole("searchbox"), "Book 1")
    await user.click(button(/^Search every book$/))

    expect(titles()).toEqual(["Book 1"])
    await user.type(screen.getByRole("searchbox"), " and no more")
    expect(screen.getByText(/^Nothing found/)).toBeVisible()
    expect(
      screen.queryByRole("button", { name: "Search every book" }),
    ).not.toBeInTheDocument()
  })

  it("shows how far each book is read", async () => {
    const readings = [
      makeReading({ progress: 0.55, secondsRead: 2880 }),
      makeReading({ status: "finished", secondsRead: 95_760 }),
      null,
      makeReading({ status: "onHold", progress: 0.3 }),
    ]
    const shelf = withStates({}, ["synced", "synced", "synced", "synced"])
    const { user } = await open({
      ...shelf,
      books: shelf.books.map((each, index) => ({
        ...each,
        reading: readings[index] ?? null,
      })),
    })
    expect(book("Book 1")).toHaveAccessibleName(
      /Reading · 55%, Read for 48 min$/,
    )
    expect(book("Book 3")).toHaveAccessibleName("Book 3")

    expect(
      within(book("Book 2")).getByRole("img", { name: "Finished" }),
    ).toBeVisible()

    await user.click(button(/^1 reading/))
    expect(titles()).toEqual(["Book 1"])
    await user.click(button(/^1 finished/))
    expect(titles()).toEqual(["Book 2"])
    await user.click(book("Book 2"))
    const panel = screen.getByRole("complementary")
    expect(within(panel).getByText("Finished")).toBeVisible()
    expect(within(panel).getByText("Read for 27 h")).toBeVisible()
    expect(within(panel).getByText("On your Kindle")).toBeVisible()
  })

  it("says so when KOReader keeps the old covers", async () => {
    const { api, user } = await open(withStates())
    api.sync.mockResolvedValue({
      sent: 1,
      failed: [],
      isCutOff: false,
      hasOldCovers: true,
    })
    await user.click(button(/^Sync/))

    expect(
      await screen.findByText("KOReader still shows the old covers"),
    ).toBeVisible()
  })

  it("marks each book that is not as it should be", async () => {
    await open(
      withStates({}, [
        "missing",
        "changed",
        "synced",
        "onlyOnKindle",
        "otherEdition",
      ]),
    )
    const marks = (name: string): (string | null)[] =>
      within(book(name))
        .queryAllByRole("img")
        .map((mark) => mark.getAttribute("aria-label"))

    expect(marks("Book 1")).toEqual(["Not on your Kindle"])
    expect(marks("Book 2")).toEqual(["Changed since the last Sync"])
    expect(marks("Book 3")).toEqual([])
    expect(marks("Book 4")).toEqual(["Only on your Kindle"])
    expect(marks("Book 5")).toEqual([])
  })

  it("gets the selected books from the menu, and only what it lacks", async () => {
    const { api, user } = await open(withStates())
    await user.click(book("Book 1"))
    await user.keyboard("{Meta>}a{/Meta}")
    await openMenu("Book 1")
    await user.click(item(/^Send to Kindle/) as HTMLElement)

    expect(api.sendToKindle).toHaveBeenCalledWith([1, 2])
  })

  it("keeps its other edition until the user says so", async () => {
    const { api, user } = await open(withStates({}, ["otherEdition"]))
    await openMenu("Book 1")
    expect(item(/^Send to Kindle/)).toHaveAttribute("aria-disabled", "true")
    await user.click(item(/^Replace/) as HTMLElement)
    expect(api.replaceOnKindle).not.toHaveBeenCalled()

    const dialog = await screen.findByRole("dialog", { name: /“Book 1”/ })
    await user.click(within(dialog).getByRole("button", { name: "Replace" }))
    expect(api.replaceOnKindle).toHaveBeenCalledWith(1)
  })

  it("gives a book of its own to the Library, and never to the Trash", async () => {
    const { api, user } = await open(withStates())
    await openMenu("Book 4")
    expect(item(/^Move to Trash/)).toBeNull()
    expect(item(/^Send to Kindle/)).toBeNull()
    await user.click(item(/^Add to Library/) as HTMLElement)

    expect(api.addFromKindle).toHaveBeenCalledWith([4])
  })

  it("is opened in Finder, ejected or taken from the status bar", async () => {
    const { api, user, changeShelf } = await open(withStates())
    expect(button(/12.3 GB free/)).toHaveAttribute(
      "title",
      "Kindle, 12.3 GB free\nOpen in Finder",
    )
    await user.click(button(/12.3 GB free/))
    expect(api.openKindle).toHaveBeenCalledOnce()
    await user.click(button(/^Eject/))
    expect(api.ejectKindle).toHaveBeenCalledOnce()

    const found = {
      ...makeShelf().kindle,
      foundFolder: "/Volumes/Kindle/ebooks",
    }
    act(() => changeShelf(makeShelf({ kindle: found })))
    await user.click(await screen.findByRole("button", { name: "Use it" }))
    expect(api.acceptFoundKindle).toHaveBeenCalledOnce()
  })
})
