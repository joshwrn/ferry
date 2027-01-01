import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import { mkdir, readFile, rename, writeFile } from "node:fs/promises"
import path from "node:path"
import { promisify } from "node:util"

import type { FoundDetails } from "../shared/domain.ts"
import { readEpub, readOpf, writeEpub } from "./epub/index.ts"
import { inTemporaryFolder } from "./files.ts"

/** calibre would split a name with "and" in it into two people, and shrink a large cover. */
const TWEAKS = JSON.stringify({
  authors_split_regex: "(?!)",
  maximum_cover_size: [10_000, 10_000],
})

/** The two that answer in seconds. With all of them, a search takes most of a minute. */
const SOURCES = ["Google", "Open Library"]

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
      "Google and Open Library do not answer. Check your internet connection, or try again later.",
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

  /** Searches for a book on the internet. Null when there is none like it. */
  public async lookUp(
    { title, authors, isbn }: LookUpQuery,
    signal?: AbortSignal,
  ): Promise<FoundDetails | null> {
    const program = this.find("fetch-ebook-metadata")
    return inTemporaryFolder(async (folder) => {
      // calibre takes the kind of picture from the name.
      const cover = path.join(folder, "cover.jpg")
      try {
        const opf = await this.run(
          program,
          [
            "--opf",
            `--cover=${cover}`,
            `--title=${title}`,
            `--authors=${authors.join(" & ")}`,
            ...(isbn ? [`--isbn=${isbn}`] : []),
            ...SOURCES.map((source) => `--allowed-plugin=${source}`),
          ],
          { timeout: MINUTE, signal },
        )
        const { isbn: _, ...details } = readOpf(opf)
        return {
          details: {
            ...details,
            authors: withoutUnknown(details.authors),
            language: shortCode(details.language),
          },
          cover: await readFile(cover).catch(() => null),
        }
      } catch (error) {
        signal?.throwIfAborted()
        const output = outputOf(error)
        // Without an answer it also says that it found nothing. Only its log tells the two apart.
        const isAnswered = !NO_ANSWER.test(output) && !wasTooSlow(error)
        if (isAnswered && output.includes("No results found")) return null
        console.error(error)
        throw isAnswered
          ? new Error("calibre could not finish the search.")
          : new NoAnswerError()
      }
    })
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
