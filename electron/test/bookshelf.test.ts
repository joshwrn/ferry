import { mkdirSync, renameSync } from "node:fs"
import path from "node:path"

import { beforeEach, expect, it, vi } from "vitest"

import { Bookshelf } from "../bookshelf.ts"
import { runJob } from "../jobs.ts"
import { SettingsStore } from "../settings.ts"
import { makeEpub, temporaryFolder } from "./make-epub.ts"

let home: string
let books: string

const openShelf = (): Bookshelf =>
  new Bookshelf(
    new SettingsStore(path.join(home, "data")),
    { onShelfChanged: () => {}, onActivity: () => {} },
    home,
  )

beforeEach(async () => {
  home = temporaryFolder()
  books = path.join(home, "Books")
  mkdirSync(books)
  await makeEpub({}, path.join(books, "Dune.epub"))
})

it("has the books of a new folder at once, also when a scan was waiting", async () => {
  const shelf = openShelf()
  await shelf.getShelf()

  const longJob = Promise.withResolvers<void>()
  void runJob(() => longJob.promise)
  void shelf.scan()
  shelf.offerLibraryFolder(books)
  const shown = shelf.acceptLibraryFolder().then(() => shelf.getShelf())
  setTimeout(longJob.resolve, 50)

  expect((await shown).books).toHaveLength(1)
})

it("finds a Library that comes back by itself", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] })
  const shelf = openShelf()
  shelf.offerLibraryFolder(books)
  await shelf.acceptLibraryFolder()
  renameSync(books, `${books} away`)
  await shelf.scan()
  expect((await shelf.getShelf()).libraryProblem).not.toBeNull()

  renameSync(`${books} away`, books)
  vi.advanceTimersByTime(3000)
  await vi.waitFor(async () =>
    expect((await shelf.getShelf()).libraryProblem).toBeNull(),
  )
  vi.useRealTimers()
})
