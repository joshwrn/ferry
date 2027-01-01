import { z } from "zod"

import type { Fetch } from "./picture.ts"

const TIMEOUT = 10_000

const LATEST = "https://api.github.com/repos/joshwrn/ferry/releases/latest"

/** A system dialog does not scroll, and grows with its text. */
const MAX_NOTES = 900

const Release = z.object({
  // It becomes a part of an address that the browser opens.
  tag_name: z.string().regex(/^v\d+\.\d+\.\d+$/),
  body: z.string().nullish(),
})

export type Update = { version: string; notes: string; page: string }

const isNewer = (version: string, than: string): boolean =>
  version.localeCompare(than, "en", { numeric: true }) > 0

/** What is new, as plain text. An item of the list is cut to its name in bold, because the page of the release
 * has the rest. The part on how to install starts at the first heading. */
const readNotes = (markdown: string): string => {
  const [news = ""] = markdown.replaceAll("\r\n", "\n").split(/^#/m)
  const text = news
    .replace(/^([-*] )\*\*(.+?)\*\*.*$/gm, "$1$2")
    .replaceAll("**", "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^[-*] /gm, "• ")
    .trim()
  if (text.length <= MAX_NOTES) return text
  const cut = text.slice(0, MAX_NOTES)
  return `${cut.slice(0, cut.lastIndexOf(" "))}…`
}

/** The newest release, or null when this is it. */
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
