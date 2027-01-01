import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import {
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it } from "vitest"

import { App } from "@/app"
import { Toaster } from "@/components/ui/toast"
import { installFakeApi, makeBook, makeShelf } from "@/test/fake-api"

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

const open = async (shelf = SHELF) => {
  const main = installFakeApi(shelf)
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Toaster>
        <App />
      </Toaster>
    </QueryClientProvider>,
  )
  await waitFor(() => expect(pageContent()).not.toBeNull())
  return { ...main, user }
}

/** What the page shows once main has answered: the books, or the heading of a page without them. */
const pageContent = (): HTMLElement | null =>
  screen.queryAllByRole("option")[0] ??
  screen.queryByRole("heading", { level: 1 })

const titles = (): string[] =>
  screen
    .queryAllByRole("option")
    .map((option) => option.getAttribute("aria-label")?.split(",")[0] ?? "")

const book = (name: string): HTMLElement =>
  screen.getByRole("option", { name: new RegExp(`^${name}`) })

const selected = (): string[] =>
  screen
    // An open menu hides the page from a screen reader.
    .queryAllByRole("option", { selected: true, hidden: true })
    .map((option) => option.getAttribute("aria-label")?.split(",")[0] ?? "")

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

    expect(api.acceptLibraryFolder).toHaveBeenCalledOnce()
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
    api.chooseLibraryFolder.mockResolvedValue({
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
      tellActivity({ label: "Adding books", done: 11, total: 94 }),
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

    await user.keyboard("{Escape}")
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
      unsupported: [],
    })
    const file = new File(["x"], "a.epub")
    await act(async () => drop(["Files"], [file]))

    expect(api.addDropped).toHaveBeenCalledWith([file])
    expect(await screen.findByText("Added 1 book")).toBeInTheDocument()
    expect(
      screen.getByText(
        "1 book already in your Library. Could not read “bad.epub”.",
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

it("says which folder cannot be the Library, in Settings", async () => {
  const { api, user } = await open()
  api.chooseLibraryFolder.mockResolvedValue({ path: "/", problem: "No." })
  await user.keyboard("{Meta>},{/Meta}")
  await user.click(screen.getByRole("button", { name: "Choose…" }))

  expect(screen.getByRole("alert")).toHaveTextContent("No.")
  expect(api.acceptLibraryFolder).not.toHaveBeenCalled()
})
