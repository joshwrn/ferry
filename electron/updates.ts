import { z } from "zod"

import type { Fetch } from "./picture.ts"

const TIMEOUT = 10_000

const LATEST = "https://api.github.com/repos/joshwrn/ferry/releases/latest"

/** A system dialog does not scroll. One that is taller than the screen hides its buttons. */
const MAX_LINES = 12
const MAX_LETTERS = 900

const Release = z.object({
  // It becomes a part of an address that the browser opens.
  tag_name: z.string().regex(/^v\d+\.\d+\.\d+$/),
  body: z.string().nullish(),
})

export type Update = { version: string; notes: string; page: string }

const isNewer = (version: string, than: string): boolean =>
  version.localeCompare(than, "en", { numeric: true }) > 0

const ITEM = "• "

/** One line of Markdown as plain text. An item of a list is cut to its name in bold, because the page of the
 * release has the rest. */
const readLine = (line: string): string =>
  line
    .trim()
    .replace(/^#+ /, "")
    .replace(/^[-*+] /, ITEM)
    .replace(/^(• )\*\*(.+?)\*\*.*$/, "$1$2")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*|`/g, "")
    .trim()

/** What is new, as plain text, without the part on how to install. */
const readNotes = (markdown: string): string => {
  const [news = ""] = markdown.split(/^#+ Install/m)
  const lines = news
    .split(/\r?\n/, 200)
    // The time that `readLine` takes grows with the square of the length.
    .map((line) => readLine(line.slice(0, 2 * MAX_LETTERS)))
    .filter(Boolean)
  const text = lines
    .slice(0, MAX_LINES)
    .map((line, index) => {
      const isInList =
        line.startsWith(ITEM) && lines[index - 1]?.startsWith(ITEM)
      return isInList ? `\n${line}` : `\n\n${line}`
    })
    .join("")
    .trim()
  if (text.length > MAX_LETTERS) {
    const cut = text.slice(0, MAX_LETTERS)
    return `${cut.slice(0, cut.lastIndexOf(" "))}…`
  }
  return lines.length > MAX_LINES ? `${text}\n…` : text
}

/** The latest release, or null when it is not newer than `current`. */
export const findUpdate = async (
  current: string,
  fetchFromWeb: Fetch,
): Promise<Update | null> => {
  const response = await fetchFromWeb(LATEST, {
    credentials: "omit",
    signal: AbortSignal.timeout(TIMEOUT),
  })
  if (!response.ok) throw new Error(`GitHub answered ${response.status}.`)
  const { tag_name, body } = Release.parse(await response.json())
  const version = tag_name.slice(1)
  if (!isNewer(version, current)) return null
  return {
    version,
    notes: readNotes(body ?? ""),
    page: `https://github.com/joshwrn/ferry/releases/tag/${tag_name}`,
  }
}
