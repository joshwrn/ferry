import { screen, within } from "@testing-library/react"
import { beforeEach, describe, expect, it } from "vitest"

import { makeBook, makeReading, makeShelf } from "@/test/fake-api"
import { openApp } from "@/test/open-app"

const SHELF = makeShelf({
  books: [
    makeBook(1, "The Dispossessed", { authors: ["Ursula K. Le Guin"] }),
    {
      ...makeBook(2, "Les Misérables", { authors: ["Victor Hugo"] }),
      reading: makeReading({ status: "reading", progress: 0.4 }),
    },
    makeBook(3, "Dune", {
      authors: ["Frank Herbert"],
      series: { name: "Dune", number: 1 },
    }),
  ],
})

const openTable = async () => {
  const page = await openApp(SHELF)
  await page.user.keyboard("{Meta>}2{/Meta}")
  return page
}

const table = () => screen.getByRole("grid", { name: "Books" })

const rows = () => within(table()).getAllByRole("row").slice(1)

const titles = () =>
  rows().map((row) => within(row).getAllByRole("cell")[1]?.textContent)

const row = (name: string) =>
  within(table()).getByRole("row", { name: new RegExp(`^${name}`) })

const heading = (name: string) =>
  within(table()).getByRole("columnheader", { name })

const sortBy = (name: string) => within(table()).getByRole("button", { name })

beforeEach(() => localStorage.clear())

describe("The table of books", () => {
  it("has a title over every column, and what is known in the rows", async () => {
    await openTable()
    expect(
      within(table())
        .getAllByRole("columnheader")
        .map(({ textContent }) => textContent),
    ).toEqual(["Cover", "Title", "Author", "Series", "Added", "Read", "Kindle"])
    expect(row("Dune")).toHaveTextContent(/Dune.*Frank Herbert.*Dune 1/)
    expect(row("Les Misérables")).toHaveTextContent("40%")
  })

  it("sorts by the title of a column, and the other way at the second click", async () => {
    const { user } = await openTable()
    expect(heading("Author")).toHaveAttribute("aria-sort", "ascending")

    await user.click(sortBy("Title"))
    expect(titles()).toEqual(["The Dispossessed", "Dune", "Les Misérables"])
    expect(heading("Title")).toHaveAttribute("aria-sort", "ascending")
    expect(heading("Author")).not.toHaveAttribute("aria-sort")

    await user.click(sortBy("Title"))
    expect(titles()).toEqual(["Les Misérables", "Dune", "The Dispossessed"])
    expect(heading("Title")).toHaveAttribute("aria-sort", "descending")
    expect(localStorage.getItem("sort")).toBe("title-reversed")
  })

  it("starts with the newest for a date", async () => {
    const { user } = await openTable()
    await user.click(sortBy("Added"))
    expect(titles()).toEqual(["Dune", "Les Misérables", "The Dispossessed"])
    expect(heading("Added")).toHaveAttribute("aria-sort", "descending")
  })

  it("has one order with the toolbar and the covers", async () => {
    const { user } = await openTable()
    await user.click(sortBy("Title"))
    await user.click(sortBy("Title"))
    await user.keyboard("{Meta>}1{/Meta}")
    expect(
      screen
        .getAllByRole("option")
        .map((option) => option.getAttribute("aria-label")?.split(",")[0]),
    ).toEqual(["Les Misérables", "Dune", "The Dispossessed"])

    // The menu always gives the usual order, also of what the books are sorted by.
    await user.click(screen.getByRole("button", { name: "Title, Z–A" }))
    await user.click(
      await screen.findByRole("menuitemradio", { name: "Title" }),
    )
    expect(localStorage.getItem("sort")).toBe("title")
  })

  it("selects rows with the mouse and the keys, in the order on the screen", async () => {
    const { user } = await openTable()
    await user.click(sortBy("Title"))
    await user.click(row("The Dispossessed"))
    await user.keyboard("{Shift>}{ArrowDown}{/Shift}")

    expect(row("The Dispossessed")).toHaveAttribute("aria-selected", "true")
    expect(row("Dune")).toHaveAttribute("aria-selected", "true")
    expect(row("Les Misérables")).toHaveAttribute("aria-selected", "false")
    expect(row("Dune")).toHaveFocus()
  })

  it("keeps the keys on the same book when the view changes", async () => {
    const { user } = await openTable()
    await user.click(row("The Dispossessed"))
    await user.keyboard("{Meta>}1{/Meta}{ArrowRight}")
    expect(screen.getByRole("option", { name: /^Dune/ })).toHaveFocus()

    await user.keyboard("{Meta>}2{/Meta}{ArrowDown}")
    expect(row("Les Misérables")).toHaveFocus()
  })

  it("gives the keys back to the books when the view changes from a title", async () => {
    const { user } = await openTable()
    await user.click(row("Dune"))
    await user.click(sortBy("Title"))
    await user.keyboard("{Meta>}1{/Meta}{ArrowRight}")
    expect(screen.getByRole("option", { name: /^Les Mis/ })).toHaveFocus()
  })

  it("leaves the keys in the search field when the view changes", async () => {
    const { user } = await openTable()
    await user.keyboard("{Meta>}f{/Meta}{Meta>}1{/Meta}")
    expect(screen.getByRole("searchbox", { name: "Search" })).toHaveFocus()
  })

  it("opens the details with Enter on a row, and not on the title of a column", async () => {
    const { user } = await openTable()
    sortBy("Title").focus()
    await user.keyboard("{Enter}")
    expect(heading("Title")).toHaveAttribute("aria-sort", "ascending")
    expect(screen.queryByRole("complementary")).toBeNull()

    await user.click(row("Dune"))
    await user.keyboard("{Enter}")
    expect(
      await screen.findByRole("form", { name: "Details of Dune" }),
    ).toBeVisible()
  })
})
