import { copyFile, readdir, readFile, rm, stat } from "node:fs/promises"
import path from "node:path"
import { DatabaseSync } from "node:sqlite"

import type { Reading, ReadingStatus } from "../shared/domain.ts"
import {
  assertUnchanged,
  mapInOrder,
  type BookFile,
  type KindleFile,
} from "./book-files.ts"
import {
  canonical,
  inTemporaryFolder,
  isDiskGone,
  isTaken,
  replaceFile,
  walk,
} from "./files.ts"
import { parseLuaTable, type LuaTable } from "./lua-table.ts"

/** What the Kindle calls the folder that the Mac mounts. */
export const KINDLE_ROOT = "/mnt/us"

/** The folder that holds `koreader/`, which is the top of the Kindle. Null when there is none. */
export const findKoreaderRoot = async (
  folder: string,
): Promise<string | null> => {
  if (await isTaken(path.join(folder, "koreader/settings"))) return folder
  const parent = path.dirname(folder)
  return parent === folder ? null : findKoreaderRoot(parent)
}

/** What KOReader calls a status. It shows `abandoned` as "On hold", and `dnf` as "Abandoned". */
const STATUSES = new Map<unknown, ReadingStatus>([
  ["complete", "finished"],
  ["abandoned", "onHold"],
  ["dnf", "abandoned"],
])

/** What KOReader wrote beside a book. */
type Sidecar = {
  reading: Pick<Reading, "status" | "progress"> | null
  hasKoreaderDetails: boolean
  /** Names the book in the statistics. KOReader works it out once, so it does not match a file that was
   * sent again. */
  md5: string | null
}

const readTable = async (file: string): Promise<LuaTable | null> => {
  try {
    return parseLuaTable(await readFile(file))
  } catch (error) {
    if (isDiskGone(error)) throw error
    return null
  }
}

/** Reads the sidecar of a book, and changes nothing in it. */
export const readSidecar = async (bookPath: string): Promise<Sidecar> => {
  const { dir, name, ext } = path.parse(bookPath)
  const folder = path.join(dir, `${name}.sdr`)
  const names = await readdir(folder).catch((error: unknown) => {
    if (isDiskGone(error)) throw error
    return []
  })
  const sidecar: Sidecar = {
    reading: null,
    hasKoreaderDetails: names.some((other) =>
      /^(?:cover\.\w+|custom_metadata\.lua)$/.test(other),
    ),
    md5: null,
  }
  if (names.length === 0) return sidecar

  const file = path.join(folder, `metadata${ext}.lua`)
  // KOReader writes the file in place, so a Kindle that lost its power can have half of it.
  const table = (await readTable(file)) ?? (await readTable(`${file}.old`))
  if (!table) return sidecar
  const summary = table.get("summary")
  const status = summary instanceof Map ? summary.get("status") : null
  const percent = table.get("percent_finished")
  const md5 = table.get("partial_md5_checksum")
  return {
    ...sidecar,
    reading: {
      status: STATUSES.get(status) ?? "reading",
      progress:
        typeof percent === "number" && percent >= 0 && percent <= 1
          ? percent
          : null,
    },
    md5: typeof md5 === "string" ? md5 : null,
  }
}

/** Opens a copy of a database, because SQLite writes files beside the one that it opens. */
const withCopy = <TResult>(
  database: string,
  use: (copy: DatabaseSync, copyPath: string) => TResult | Promise<TResult>,
): Promise<TResult> =>
  inTemporaryFolder(async (folder) => {
    const copyPath = path.join(folder, "copy.sqlite3")
    await copyFile(database, copyPath)
    if (await isTaken(`${database}-wal`))
      await copyFile(`${database}-wal`, `${copyPath}-wal`)
    const copy = new DatabaseSync(copyPath)
    try {
      return await use(copy, copyPath)
    } finally {
      if (copy.isOpen) copy.close()
    }
  })

/** Any disk can be plugged in, and a view can be a search without an end. */
const hasTable = (database: DatabaseSync, name: string): boolean =>
  database
    .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = ?")
    .get(name) !== undefined

/** The clock of a Kindle can say anything. */
const toTime = (seconds: unknown): number | null =>
  new Date(Number(seconds) * 1000).getTime() || null

type Times = Pick<Reading, "secondsRead" | "lastReadAt">

const NO_TIMES: Times = { secondsRead: null, lastReadAt: null }

/** How long and when each book was read. A book that got another title has several rows. */
const readStatistics = async (
  root: string | null,
): Promise<Map<string, Times>> => {
  const database =
    root && path.join(root, "koreader/settings/statistics.sqlite3")
  if (!database || !(await isTaken(database))) return new Map()
  return withCopy(database, (copy) => {
    if (!hasTable(copy, "book")) return new Map()
    const rows = copy
      .prepare(
        "SELECT md5, sum(total_read_time) AS seconds, max(last_open) AS last FROM book GROUP BY md5",
      )
      .all()
    return new Map(
      rows.map(({ md5, seconds, last }) => [
        String(md5),
        { secondsRead: Number(seconds) || null, lastReadAt: toTime(last) },
      ]),
    )
  })
}

/** Adds what KOReader says to the books of a scan. */
export const addReading = async (
  files: BookFile[],
  root: string | null,
): Promise<KindleFile[]> => {
  const statistics = await readStatistics(root).catch((error: unknown) => {
    if (isDiskGone(error)) throw error
    console.error(error)
    return new Map<string, Times>()
  })
  return mapInOrder(files, async (file) => {
    const { reading, hasKoreaderDetails, md5 } = await readSidecar(file.path)
    const times = (md5 && statistics.get(md5)) || NO_TIMES
    return {
      ...file,
      reading: reading && { ...reading, ...times },
      hasKoreaderDetails,
    }
  })
}

const sizeOf = async (file: string): Promise<number> =>
  (await isTaken(file)) ? (await stat(file)).size : 0

/** Makes KOReader read the covers and the titles of these books again. It keeps them in a database of its
 * own, and does not see that a file has changed. Its own "Refresh" deletes the same rows. */
export const refreshCovers = async (
  root: string,
  bookPaths: string[],
): Promise<void> => {
  const database = path.join(root, "koreader/settings/bookinfo_cache.sqlite3")
  if (bookPaths.length === 0 || !(await isTaken(database))) return
  // KOReader was cut off while it wrote, and puts that right itself when it starts. Until then these belong
  // to the old database, and would damage one that takes its place.
  for (const ending of ["-wal", "-journal"])
    if ((await sizeOf(`${database}${ending}`)) > 0)
      throw new Error("KOReader has not finished with its covers.")
  // This app can have been cut off here as well.
  const { drafts } = await walk(path.dirname(database))
  for (const draft of drafts) await rm(draft, { force: true })

  const { size, mtimeMs: modifiedAt } = await stat(database)
  // macOS lists `é` of a FAT32 disk as two characters, and KOReader keeps it as one.
  const stale = new Set(
    bookPaths.map((file) =>
      canonical(path.join(KINDLE_ROOT, path.relative(root, file))),
    ),
  )
  await withCopy(database, async (copy, copyPath) => {
    if (!hasTable(copy, "bookinfo")) return
    const rows = copy
      .prepare("SELECT rowid AS id, directory, filename FROM bookinfo")
      .all()
      .filter(({ directory, filename }) =>
        stale.has(canonical(`${String(directory)}${String(filename)}`)),
      )
    if (rows.length === 0) return
    const remove = copy.prepare("DELETE FROM bookinfo WHERE rowid = ?")
    for (const { id } of rows) remove.run(Number(id))
    const [check] = copy.prepare("PRAGMA quick_check").all()
    if (check?.quick_check !== "ok")
      throw new Error("The covers of KOReader are damaged.")
    // Until it is closed, the rows are gone only from a file beside the copy.
    copy.close()
    await replaceFile(copyPath, database, () =>
      assertUnchanged({ path: database, size, modifiedAt }),
    )
  })
}
