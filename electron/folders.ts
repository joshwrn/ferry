import { existsSync, readFileSync, realpathSync, statSync } from "node:fs"
import path from "node:path"

import type { Side } from "../shared/domain.ts"
import { canonical } from "./files.ts"

/** The database of a calibre library. Renaming a file beside it breaks calibre. */
export const CALIBRE_DATABASE = "metadata.db"

const CALIBRES_OWN =
  "This is calibre’s own library. Choose another folder, and your books can be copied in."
const INSIDE_EACH_OTHER =
  "The Library and the Kindle folder cannot be inside each other."
const VOLUMES = "/Volumes"

const TOO_WIDE = "Choose a folder that is only for books."
const GONE = "This folder is not there."

/** Where calibre keeps its books, when it is used on this Mac. */
export const findCalibreLibrary = (home: string): string | null => {
  try {
    const preferences: unknown = JSON.parse(
      readFileSync(
        path.join(home, "Library/Preferences/calibre/global.py.json"),
        "utf8",
      ),
    )
    const library =
      preferences instanceof Object && "library_path" in preferences
        ? preferences.library_path
        : null
    return typeof library === "string" && existsSync(library) ? library : null
  } catch {
    return null
  }
}

/** The real place of a folder, also of one that is not there yet. */
const realPlace = (folder: string): string => {
  const parent = path.dirname(folder)
  try {
    return realpathSync.native(folder)
  } catch {
    return parent === folder
      ? folder
      : path.join(realPlace(parent), path.basename(folder))
  }
}

const isWithin = (inner: string, outer: string): boolean => {
  const relative = path.relative(
    canonical(realPlace(outer)),
    canonical(realPlace(inner)),
  )
  return relative.split(path.sep)[0] !== ".." && !path.isAbsolute(relative)
}

const overlaps = (one: string, other: string): boolean =>
  isWithin(one, other) || isWithin(other, one)

const isInCalibreLibrary = (folder: string): boolean => {
  const database = path.join(folder, CALIBRE_DATABASE)
  if (statSync(database, { throwIfNoEntry: false })?.isFile()) return true
  const parent = path.dirname(folder)
  return parent !== folder && isInCalibreLibrary(parent)
}

const isTopOfDisk = (folder: string): boolean => {
  const place = realPlace(folder)
  const parent = path.dirname(place)
  return parent === place || parent === VOLUMES
}

/** What the folders are compared with. */
export type Surroundings = {
  home: string
  calibreLibrary: string | null
  /** The folder of the other side, when it is chosen. */
  otherFolder: string | null
}

/** Why a folder cannot be used, or null when it can. */
export const checkFolder = (
  side: Side,
  folder: string,
  { home, calibreLibrary, otherFolder }: Surroundings,
): string | null => {
  if (statSync(folder, { throwIfNoEntry: false })?.isFile()) return GONE
  if (isInCalibreLibrary(realPlace(folder))) return CALIBRES_OWN
  if (isWithin(home, folder) || isWithin(VOLUMES, folder)) return TOO_WIDE
  if (side === "library" && isTopOfDisk(folder)) return TOO_WIDE
  if (calibreLibrary && overlaps(folder, calibreLibrary)) return CALIBRES_OWN
  if (otherFolder && overlaps(folder, otherFolder)) return INSIDE_EACH_OTHER
  return null
}

/** A folder the way the page shows it: `~/Books`. */
export const displayPath = (folder: string, home: string): string =>
  folder === home || folder.startsWith(home + path.sep)
    ? `~${folder.slice(home.length)}`
    : folder
