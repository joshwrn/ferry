import { randomUUID } from "node:crypto"
import { createReadStream, createWriteStream, type Dirent } from "node:fs"
import {
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  rename,
  rm,
  rmdir,
  stat,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import path from "node:path"
import { pipeline } from "node:stream/promises"

const DRAFT = /^\.bc-.*\.part$/

const MAX_CHARACTERS = 80
/** A file name holds two parts, ` - `, ` (2)` and `.epub`, in the 255 bytes that the disk allows. */
const MAX_BYTES = 118

/** Runs `use` with a folder outside the books, which is gone afterwards. */
export const inTemporaryFolder = async <TResult>(
  use: (folder: string) => Promise<TResult>,
): Promise<TResult> => {
  const folder = await mkdtemp(path.join(tmpdir(), "better-calibre-"))
  try {
    return await use(folder)
  } finally {
    await rm(folder, { recursive: true, force: true })
  }
}

/** One form for names that are the same to the disk. macOS lists `é` from a FAT32 disk as two
 * characters, and the disks ignore case. To them `ß` is `ss` as well, which only `toUpperCase` knows. */
export const canonical = (name: string): string =>
  name.normalize("NFC").toUpperCase().toLowerCase()

const shorten = (text: string): string => {
  let short = ""
  let length = 0
  for (const character of text) {
    if (length === MAX_CHARACTERS) break
    if (Buffer.byteLength(short + character) > MAX_BYTES) break
    short += character
    length += 1
  }
  return short
}

/** A part of a path that the Mac and the Kindle both accept. */
export const safeName = (text: string | null | undefined): string => {
  const name = (text ?? "")
    .normalize("NFC")
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, "_")
    .replace(/^[.\s]+/, "")
  return shorten(name).replace(/[.\s]+$/, "") || "Unknown"
}

const hasCode = (error: unknown, ...codes: string[]): boolean =>
  error instanceof Error &&
  "code" in error &&
  typeof error.code === "string" &&
  codes.includes(error.code)

const isMissing = (error: unknown): boolean => hasCode(error, "ENOENT")

/** The whole disk went away, which says nothing about one file or folder on it. */
export const isDiskGone = (error: unknown): boolean =>
  hasCode(error, "ENXIO", "ENODEV")

export const listNames = async (folder: string): Promise<string[]> => {
  try {
    return await readdir(folder)
  } catch (error) {
    if (isMissing(error)) return []
    throw error
  }
}

export const isFolder = async (folder: string): Promise<boolean> => {
  try {
    return (await stat(folder)).isDirectory()
  } catch (error) {
    if (isMissing(error)) return false
    throw error
  }
}

/** macOS asks the user before an app may read a folder such as Documents, and the user can say no. */
const isForbidden = (error: unknown): boolean =>
  hasCode(error, "EPERM", "EACCES")

/** Why a folder that is there cannot be read, in words for the user. */
export const folderProblem = (error: unknown): string =>
  isForbidden(error)
    ? "macOS does not let the app read this folder. You can allow it in System Settings, under Privacy & Security."
    : "The disk could not read this folder."

/** Puts an error of the disk in words for the user. Any other error is one of the app, and has them. */
export const asSaveError = (error: unknown): unknown => {
  if (!(error instanceof Error) || !("syscall" in error)) return error
  const reason = hasCode(error, "ENOSPC")
    ? "The disk is full."
    : "The disk could not save this book."
  return new Error(
    isForbidden(error)
      ? "macOS does not let the app change this book. Get Info in Finder says whether it is locked."
      : reason,
    { cause: error },
  )
}

/** Asks the disk, because only the disk knows which names are the same to it. */
export const isTaken = async (place: string): Promise<boolean> => {
  try {
    await lstat(place)
    return true
  } catch (error) {
    if (isMissing(error)) return false
    throw error
  }
}

/** Makes a folder in one that is there. It never makes the folders above it. */
export const makeFolder = async (folder: string): Promise<void> => {
  try {
    await mkdir(folder)
  } catch (error) {
    if (!hasCode(error, "EEXIST")) throw error
  }
}

/** The path of a name inside a folder, in the case that it already has there. */
export const existingPath = async (
  folder: string,
  name: string,
): Promise<string> => {
  const names = await listNames(folder)
  const same = names.find((other) => canonical(other) === canonical(name))
  return path.join(folder, same ?? name)
}

/** A file path in this folder that nothing has: `Title - Author (2).epub` when the first is taken. For a
 * file that is moving, its `own` path is free. */
export const freePath = async (
  folder: string,
  name: string,
  extension: string,
  own?: string,
): Promise<string> => {
  const isOwn = (place: string): boolean =>
    own !== undefined && canonical(place) === canonical(own)
  let place = path.join(folder, name + extension)
  for (let number = 2; !isOwn(place) && (await isTaken(place)); number += 1)
    place = path.join(folder, `${name} (${number})${extension}`)
  return place
}

/** What is in a folder, without what Finder writes there. */
export const listContent = async (folder: string): Promise<string[]> =>
  (await listNames(folder)).filter((name) => name !== ".DS_Store")

/** Removes folders that are left with nothing in them but what Finder writes. It goes up from `folder`,
 * and never as far as `root`. */
export const removeEmptyFolders = async (
  folder: string,
  root: string,
): Promise<void> => {
  const relative = path.relative(root, folder)
  if (relative === "" || relative.startsWith("..")) return
  if ((await listContent(folder)).length > 0) return
  await rm(path.join(folder, ".DS_Store"), { force: true })
  try {
    // It fails when something has just come in.
    await rmdir(folder)
  } catch {
    return
  }
  await removeEmptyFolders(path.dirname(folder), root)
}

/** Copies a file beside its destination, whole and on the disk, and gives the path of the copy. The
 * name starts with a dot and does not end in `.epub`, so neither this app nor KOReader takes it for a
 * book. It copies the bytes alone, and not the dates and the rights of the source. */
const writeDraft = async (
  source: string,
  destination: string,
): Promise<string> => {
  const folder = path.dirname(destination)
  const name = `.bc-${randomUUID()}.part`
  const draft = path.join(folder, name)
  try {
    await pipeline(
      createReadStream(source),
      createWriteStream(draft, { flags: "wx", flush: true }),
    )
    // macOS notes on every new file which program made it. The disk of a Kindle has no place for that,
    // so it gets a second file, which would follow the book as `._Title.epub`.
    await rm(path.join(folder, `._${name}`), { force: true })
    return draft
  } catch (error) {
    await rm(draft, { force: true }).catch(() => {})
    throw error
  }
}

/** Puts a draft in its place. `check` runs at the last moment, and throws to leave everything as it is. */
const moveDraft = async (
  draft: string,
  destination: string,
  check: () => Promise<void>,
): Promise<void> => {
  try {
    await check()
    await rename(draft, destination)
  } catch (error) {
    await rm(draft, { force: true }).catch(() => {})
    throw error
  }
}

/** Copies a file to a name that nothing in the folder has. It fails when the name is taken. */
export const placeNew = async (
  source: string,
  destination: string,
): Promise<void> =>
  moveDraft(await writeDraft(source, destination), destination, async () => {
    if (await isTaken(destination))
      throw new Error(`${path.basename(destination)} is already there.`)
  })

/** Copies a file over another one. This is the only function that overwrites a book. `check` throws when
 * one of the two is no longer what the caller took it for. */
export const replaceFile = async (
  source: string,
  destination: string,
  check: () => Promise<void>,
): Promise<void> =>
  moveDraft(await writeDraft(source, destination), destination, check)

/** Gives a file or a folder another path, which can be the same one in another case. It fails when
 * something else has that path. */
export const move = async (from: string, to: string): Promise<void> => {
  if (from === to) return
  if ((await isTaken(to)) && (await lstat(to)).ino !== (await lstat(from)).ino)
    throw new Error(`${path.basename(to)} is already there.`)
  await rename(from, to)
}

export type FoundFiles = {
  files: string[]
  /** What a write that was cut off has left behind. */
  drafts: string[]
}

/** Every file under a folder, in order. Names that start with a dot are left out. A folder that
 * `canEnter` turns down is left alone, and so is one inside it that cannot be opened. */
export const walk = async (
  folder: string,
  canEnter: (entries: Dirent[]) => boolean = () => true,
): Promise<FoundFiles> => {
  const entries = await readdir(folder, { withFileTypes: true })
  const found: FoundFiles = { files: [], drafts: [] }
  if (!canEnter(entries)) return found

  for (const entry of entries.toSorted((a, b) => (a.name < b.name ? -1 : 1))) {
    const entryPath = path.join(folder, entry.name)
    if (DRAFT.test(entry.name)) found.drafts.push(entryPath)
    if (entry.name.startsWith(".")) continue
    if (entry.isFile()) found.files.push(entryPath)
    if (!entry.isDirectory()) continue
    try {
      const inside = await walk(entryPath, canEnter)
      found.files.push(...inside.files)
      found.drafts.push(...inside.drafts)
    } catch (error) {
      if (isDiskGone(error)) throw error
    }
  }
  return found
}
