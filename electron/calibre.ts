import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"
import { promisify } from "node:util"

import { z } from "zod"

import type { FoundDetails } from "../shared/domain.ts"
import { readEpub, readOpf, writeEpub } from "./epub/index.ts"

/** calibre would split a name with "and" in it into two people, and shrink a large cover. */
const TWEAKS = JSON.stringify({
  authors_split_regex: "(?!)",
  maximum_cover_size: [10_000, 10_000],
})

const NOTHING_FOUND = "No results found"

/** What `fetch-ebook-metadata` does, but for every match and not only the first. It gives the address of each
 * cover, and not the picture. */
const SEARCH = `
import json, sys
from io import BytesIO
from threading import Event
from calibre.customize.ui import metadata_plugins
from calibre.ebooks.metadata.opf2 import metadata_to_opf
from calibre.ebooks.metadata.sources.base import create_log
from calibre.ebooks.metadata.sources.identify import identify
from calibre.ebooks.metadata.sources.update import patch_plugins

patch_plugins()
log = BytesIO()
matches = identify(create_log(log), Event(), timeout=30, **json.loads(sys.argv[-1]))
if not matches:
    sys.exit(log.getvalue().decode("utf-8", "replace") + "\\n${NOTHING_FOUND}")
google = next(p for p in metadata_plugins(["identify"]) if p.name == "Google")
answer = []
# calibre runs this inside a function, where a comprehension of a Python before 3.12 does not see these names.
for match in matches:
    answer.append({
        "id": match.identifiers["google"],
        "opf": metadata_to_opf(match).decode("utf-8"),
        "cover": google.get_cached_cover_url(match.identifiers),
    })
print(json.dumps(answer))
`

const Matches = z.array(
  z.object({ id: z.string(), opf: z.string(), cover: z.url().nullable() }),
)

const MINUTE = 60_000

/** calibre writes a page of text for each step. */
const MAX_OUTPUT = 50 * 2 ** 20

/** What calibre writes for a title or an author that a book does not have. */
const UNKNOWN = "Unknown"

/** What its log says when a site did not answer, or wanted no more questions for now. */
const NO_ANSWER = /urlopen|HTTP Error|timed out/

export class NoAnswerError extends Error {
  public constructor() {
    super(
      "Google does not answer. Check your internet connection, or try again later.",
    )
  }
}

export type LookUpQuery = {
  title: string
  authors: string[]
  isbn: string | null
}

/** calibre gives a language as `eng`, and an EPUB has it as `en`. */
const shortCode = (language: string | null): string | null => {
  try {
    return language && (Intl.getCanonicalLocales(language)[0] ?? language)
  } catch {
    return language
  }
}

export const withoutUnknown = (authors: string[]): string[] =>
  authors.filter((author) => author !== UNKNOWN)

const readMatch = ({
  id,
  opf,
  cover,
}: z.infer<typeof Matches>[number]): FoundDetails => {
  const { isbn: _, ...details } = readOpf(opf)
  return {
    id,
    details: {
      ...details,
      authors: withoutUnknown(details.authors),
      language: shortCode(details.language),
    },
    cover:
      cover === null
        ? null
        : {
            source: "Google",
            preview: cover,
            // The largest that Google has.
            address: `${cover}&zoom=0`,
            // The dialog leaves out the cover of a match that seems to be another book.
            isSure: true,
          },
  }
}

const outputOf = (error: unknown): string =>
  error instanceof Error && "stderr" in error ? String(error.stderr) : ""

const wasTooSlow = (error: unknown): boolean =>
  error instanceof Error && "killed" in error && error.killed === true

/** The calibre that the user has on this Mac. It gets a folder of its
 * own for its settings, so the user's calibre is not read and not changed. */
export class Calibre {
  private readonly configFolder: string
  private readonly applications: string[]

  public constructor({
    configFolder,
    applications,
  }: {
    configFolder: string
    /** The folders where it can be installed. */
    applications: string[]
  }) {
    this.configFolder = configFolder
    this.applications = applications
  }

  /** The user can install it, or throw it away, while the app is open. */
  public get isInstalled(): boolean {
    return this.programs !== undefined
  }

  /** Makes an EPUB of a book in another format. Fails for one that is protected or broken. */
  public async convert(
    source: string,
    target: string,
    signal?: AbortSignal,
  ): Promise<void> {
    await this.run(
      this.find("ebook-convert"),
      // calibre would otherwise draw a cover for a book that has none, and another one each time.
      [source, target, "--no-default-epub-cover"],
      { timeout: 10 * MINUTE, signal },
    )
    const { title, authors } = (await readEpub(target)).details
    if (title !== UNKNOWN && !authors.includes(UNKNOWN)) return
    const unnamed = `${target}.unnamed`
    await rename(target, unnamed)
    await writeEpub(unnamed, target, {
      details: {
        title: title === UNKNOWN ? path.parse(source).name : title,
        authors: withoutUnknown(authors),
      },
      cover: null,
    })
  }

  /** Searches for a book on the internet. Gives every match, the best one first. */
  public async lookUp(
    { title, authors, isbn }: LookUpQuery,
    signal?: AbortSignal,
  ): Promise<FoundDetails[]> {
    const query = {
      title,
      authors,
      identifiers: isbn ? { isbn } : {},
      allowed_plugins: ["Google"],
    }
    const program = this.find("calibre-debug")
    try {
      const answer = await this.run(
        program,
        ["--command", SEARCH, "--", JSON.stringify(query)],
        { timeout: MINUTE, signal },
      )
      return Matches.parse(JSON.parse(answer)).map(readMatch)
    } catch (error) {
      signal?.throwIfAborted()
      const output = outputOf(error)
      // Without an answer it also finds nothing. Only its log tells the two apart.
      const isAnswered = !NO_ANSWER.test(output) && !wasTooSlow(error)
      if (isAnswered && output.includes(NOTHING_FOUND)) return []
      console.error(error)
      throw isAnswered
        ? new Error("calibre could not finish the search.")
        : new NoAnswerError()
    }
  }

  private get programs(): string | undefined {
    return this.applications
      .map((folder) => path.join(folder, "calibre.app/Contents/MacOS"))
      .find((folder) => existsSync(folder))
  }

  private find(program: string): string {
    if (!this.programs) throw new Error("calibre is not on this Mac.")
    return path.join(this.programs, program)
  }

  private async run(
    program: string,
    parameters: string[],
    options: { timeout: number; signal?: AbortSignal | undefined },
  ): Promise<string> {
    await this.writeSettings()
    // No shell, so nothing in the details of a book can be a command.
    const { stdout } = await promisify(execFile)(program, parameters, {
      ...options,
      maxBuffer: MAX_OUTPUT,
      env: {
        ...process.env,
        CALIBRE_CONFIG_DIRECTORY: this.configFolder,
        CALIBRE_CACHE_DIRECTORY: path.join(this.configFolder, "cache"),
        // `UNKNOWN` and the log are read, and calibre would translate them.
        CALIBRE_OVERRIDE_LANG: "en",
      },
    })
    return stdout
  }

  private async writeSettings(): Promise<void> {
    // Without the folder for plugins, calibre shares the one of the user.
    await mkdir(path.join(this.configFolder, "plugins"), { recursive: true })
    const file = path.join(this.configFolder, "tweaks.json")
    // Another command can be reading it, and must not find half of it.
    if ((await readFile(file, "utf8").catch(() => null)) !== TWEAKS)
      await writeFile(file, TWEAKS)
  }
}
