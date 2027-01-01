# Better Calibre: the build plan

A Mac app that keeps EPUBs in an organised folder, edits them, and syncs them to KOReader on a Kindle.
It replaces calibre for one person. It is meant to be simple, beautiful and delightful, so a feature that makes it less
simple needs a strong reason.

Six PRs, in order. Each leaves a working app, and each has its own sub-issue under the main issue in
[joshwrn/better-calibre](https://github.com/joshwrn/better-calibre/issues).

## Goal

- Drop EPUBs on the window. They are copied into `Library/Author/Title/Title - Author.epub`.
- See the whole library as a grid of covers or a list, and search it.
- See at a glance which books are not on the Kindle, which are only on the Kindle, and how many of each.
- Press one button, and every missing or edited book goes to the chosen folder on the Kindle. The reading
  position, highlights and status in KOReader survive.
- Change a book's details or cover. The change is saved in the EPUB itself.
- Plug in the Kindle and see how far each book is read, and which are finished.

Editing, the Library and Sync need nothing else installed. Converting other formats and looking up details run calibre's commands, so
for those calibre stays on the Mac.

## Words

| Word | Meaning |
|---|---|
| Library | The folder on the Mac that holds the books. |
| Kindle folder | The folder on the Kindle that books are sent to. |
| Shelf | What the window shows: every Library book and every Kindle book, paired. |
| Text key | A hash of a book's chapters and pictures, without its cover. Editing details or the cover does not change it. |
| Contents key | A hash of every file inside the EPUB. Any edit changes it. |
| Locked book | One that can be read and sent but not edited, because an edit could damage it. |
| Sidecar | KOReader's `<name>.sdr` folder beside a book, which holds the reading position. |

## What exists

### This repo

- One commit: a window that shows version numbers. `electron/main.ts`, `electron/preload.ts`,
  `electron/api.d.ts`, `src/app.tsx`, `src/main.tsx`, `src/main.css`. No tests, no `docs/`, no `CONTEXT.md`.
  (read, `e6528c2`)
- Vite 8, Electron 45.8.3, React 19, TypeScript 7.1, Biome. The renderer is sandboxed and loads from disk
  with a CSP in `index.html`. (`package.json`, `vite.config.mts`, `index.html`)

### whisper-transcribe, the source of the look

Paths are under `/Users/josh/code/whisper-transcribe`.

- The UI is shadcn in the `base-nova` style on `@base-ui/react`, Tailwind 4, Geist, lucide.
  (`electron/components.json`, `electron/package.json`)
- The components this app needs import only `@/lib/utils`, except: `dialog`, `sheet` and `popover`
  (`lib/page-overlay`, `lib/scrim`), `toast` (`lib/restart-hold`), `textarea` and `kbd` (`lib/shortcuts`).
  (grep of their imports)
- `electron/src/index.css` is 1375 lines. About 500 are the theme and base. The rest is Mermaid, Excalidraw,
  prose, avatars and the terminal. (read)
- Transparency: the window has `vibrancy: "sidebar"`, `visualEffectState: "active"`,
  `backgroundColor: "#00000000"` and `titleBarStyle: "hiddenInset"` (`electron/main/main.ts:295-340`). The
  page is translucent only under `.dark[data-transparent]` (`index.css:340-364`), and the setting is **off** by
  default (`electron/main/settings.ts:83`).
- `docs/design.md`, `docs/react.md`, `docs/typescript.md` and `docs/comments.md` hold the rules.

### This Mac, its calibre library and the Kindle

- calibre 9.21 is in `/Applications/calibre.app`. Its library is `~/Calibre Library`: 16 books, 13 with an
  EPUB, 3 with only a MOBI. (`find`, 31 December; one was added that evening) Its path is `library_path` in
  `~/Library/Preferences/calibre/global.py.json`.
- The EPUBs there already hold what calibre shows. Titles, authors, series, publishers, tags and descriptions were the same in
  every EPUB and its `metadata.opf`; only the writing of dates differed. (compared all 13)
- `file-as`, the sort name of an author, is missing or wrong in 7 of the 13: `Unknown`, or the book's title. (same script)
- 8 of the 13 EPUBs have a description. All are HTML, escaped, with entities such as `&bull;` in it. 5 of the 8 are written as
  `<description xmlns="http://purl.org/dc/elements/1.1/">`, with no `dc:`. (read each OPF)
- calibre writes the year `0101` for "no date", and one "author" there is `Miguel De Cervantes Saavedra; Edith Grossman; Harold Bloom`.
- The Kindle mounts at `/Volumes/Kindle` as FAT32 over USB, 12 GB free. KOReader is v2026.07.2 with
  `home_dir = /mnt/us/koreader/books`, which is `/Volumes/Kindle/koreader/books`, and
  `document_metadata_folder = "doc"`. (`mount`, `settings.reader.lua`)
- That folder holds 10 EPUBs, flat, named `Title - Author.epub`, two with long download names. (`ls`)

### The calibre commands

All run on copies.

- **`ebook-meta` is not safe to edit with**, so this app does not. It was the first choice, and it was right on all 13 EPUBs in the common case. Then:
  - It splits authors at "and", "with" and `&`, also when only the title was edited. `Arkady and Boris Strugatsky` became two people.
  - It shrinks a cover over 1650 × 2200, draws one for a book that has none, and turns PNG data in a `.jpg` into a JPEG, on any edit.
  - In a ZIP made by macOS `zip` it renamed `Bild-ä.jpg` to `Bild-├ñ.jpg`, left the old name in the OPF, and exited 0. The picture is then lost.
  - It ignores an empty title, an empty date in EPUB 2, and a new cover for a GIF or WebP one, without an error.
- `ebook-convert book.mobi book.epub` took 0.8 s, with title, author and cover intact. Two MOBIs tried, both worked. Converting one twice gave
  identical chapters; only `content.opf` and `toc.ncx` differed. A file it cannot read exits 1 and leaves no output.
- `fetch-ebook-metadata -p Google -p "Open Library" --cover=…` took 2 to 5 s. The details come from Google and the cover, a small one
  (27 to 46 KB), from Open Library. With every source it took 47 s. It often finds another edition: *Dracula* came back as
  `Dracula ( Annotated)` from `Independently Published`, and *The Poppy War* with `(The Poppy War, Book 1)` in its title.

### Writing an EPUB ourselves

A prototype of about 60 dense lines on `yauzl`, `yazl` and `@xmldom/xmldom`, run on copies in Node. It is in
`/private/tmp/claude-501/s/380570670375/scratchpad/w/` (`epub.mjs`, and the runs `t.mjs`, `odd.mjs`, `hunt3.mjs`) until a restart clears that folder. The rules in PR 2
and PR 4 are all of it.

- On all 13 EPUBs it set every field and a new cover, then cleared every optional field. Each time the fields read back right, the text key was the same,
  every other entry was identical, and so was the OPF outside its `<metadata>`. calibre, as a second reader, saw the same title, authors, series, publisher, tags,
  language, year and cover. 140 ms a book.
- Of 53 odd books made for the purpose, it edited 44 right and refused 9 without harm. They are in Tests.
- xmldom calls a stray quote an `error`, not a `fatalError`, and turns the whole tag into text. Writing the whole OPF back then **removed a chapter from the book**.
  So the writer never touches anything outside `<metadata>`.

### KOReader

From its source at v2026.07.1 (v2026.07.2 is identical), with file and line. The full report is
`/private/tmp/claude-501/s/380570670375/scratchpad/research-koreader.md`, until a restart clears it.

- The sidecar is found by the book's **path**. Overwriting a book at the same path keeps the position,
  highlights and status (`docsettings.lua:221-296`). Renaming it loses them.
- A position is stored as the number of a spine item plus a path in it. Adding, removing or reordering a spine
  item breaks every position and highlight in the book (`epubfmt.cpp:1846, 1902`).
- KOReader **never refreshes its cached cover and title** when a file changes. They are in
  `koreader/settings/bookinfo_cache.sqlite3`, keyed by folder and filename. Its own "Refresh" deletes the row
  (`bookinfomanager.lua:592-600`).
- `percent_finished` is 0 to 1. `summary.status` is `reading`, `abandoned` ("On hold") or `complete`
  ("Finished"). Finished is the status and never the percentage (`booklist.lua:365-378`).
- A `cover.*` or `custom_metadata.lua` in the `.sdr` wins over the EPUB. *Lonesome Dove* has such a cover.
- Reading time and the time last read are in `statistics.sqlite3`, keyed by title, authors and the MD5 stored in the sidecar. It is a
  WAL database, so opening it in place can leave files on the Kindle.
- The file time of a sidecar is 7 to 8 hours ahead, because the Kindle writes UTC and a Mac reads FAT32 times as local. `last_open` in the
  statistics is right. (compared on all 7)
- `._*` and dot files are hidden. A leftover `.x.epub` can still be indexed, and `.x.part` cannot.
- KOReader should not be running while the Kindle is mounted over USB: its start script stops the USB storage service
  (`koreader.sh:309-348`). Concluded from the source, not tried on the Kindle.

### Tried in Electron's own Node

- **Pairing works.** All 10 Kindle books paired with the right Library book by text key, including the two
  with long download names, and all 10 had equal contents keys. Both keys come from the ZIP directory, the OPF and
  `container.xml`, so no book is read whole. With the pictures in it, the text key survived a cover and publisher edit on all 13 EPUBs.
- On a FAT32 disk image: writing a `.part` and renaming it over an existing file works. Names come back in
  decomposed Unicode (`é` as two characters), while KOReader sees the composed form. `: ? * " < > |` are accepted by macOS and stored as private
  characters that the Kindle cannot read. Times are rounded to 2 s. macOS adds a `._name` file beside each file.
- `fs.watch("/Volumes")` fires on mount and on eject. `diskutil eject` works, and an open watcher on the volume
  does not block it.
- `node:sqlite` is available. Deleting one row from a copy of the real `bookinfo_cache.sqlite3` left it valid,
  kept the display settings, and left no extra files.
- A 40-line reader parsed all 7 real sidecars: *Lonesome Dove* `complete`, 26.6 h; *Fear and Loathing* 54.8%.

## How it fits together

Main does all the work and holds the truth. The renderer draws the Shelf and sends requests.

```
shared/domain.ts   the types both sides share
shared/ipc.ts      the channels and the type of window.api

electron/jobs.ts      runJob(job)             one job at a time
electron/files.ts     placeNew, replaceFile, safeName, walkBooks
electron/folders.ts   checkFolder(side, path) why a folder cannot be used
electron/epub.ts      readEpub, writeEpub     the only file that knows what is inside an EPUB
electron/calibre.ts   convert, look up        the only file that runs a calibre command
electron/library.ts   scan, add, update, trash
electron/kindle.ts    scan, send, eject
electron/koreader.ts  progress, refreshCovers
electron/shelf.ts     buildShelf(library, kindle)   pure: pairs, states, counts
```

Four rules carry the design. They go in `docs/invariants.md`.

1. **The EPUB is the truth.** There is no database. Names and folders are made from the EPUB's details and never read back as
   details. Everything in `userData` except `settings.json` can be deleted and is rebuilt.
2. **A book file is replaced whole or not at all.** Both ways to write one put `.bc-<random>.part` in the destination folder, flush it,
   and rename it. `placeNew` fails when the name is taken. `replaceFile` is the only one that overwrites.
3. **A book on the Kindle is overwritten only by a book with the same text key**, and never renamed, moved or deleted. The one
   exception is "Replace the Kindle's copy", which the user confirms.
4. **One job touches book files at a time.** Scan, add, save, trash, Sync, Send, Eject and the KOReader cover refresh all go through `runJob`. A
   job looks at the disk after it starts, never before, and brings the scan up to date before it returns. Converting and looking up
   work on copies in a temporary folder, so they run outside it, and only their last step is a job.

**Every file has a number.** Main gives one to a file when a scan first finds its path, compared composed, moves it along when the app moves the file, and never gives it out again.
The page only ever sends numbers, so it cannot name a file that main did not find, and a save that waits in the queue still finds its book after
the one before it moved the folder. A file that is renamed outside the app is a new number.

`epub.ts` holds one set of rules for reading and writing, so what it writes is what it reads. Callers know fields and covers, and nothing of OPF or ZIP.

`shelf.ts` is the seam worth protecting: two lists in, one Shelf out, no disk. It is where most tests go.

## Changes

### PR 1: The look

The window, the theme and the docs, with nothing in them yet.

- **Copy from `electron/src/components/ui/`**: `badge button checkbox context-menu dialog dropdown-menu form input input-group kbd label
  popover progress select separator skeleton switch textarea toast tooltip`. Also `components/settings/settings-section.tsx`, `lib/utils.ts`,
  `lib/scrim.ts`, `lib/use-live-ref.ts`, `components.json`. Keep `components/ui` as it is except for these imports:
  - `dialog` and `popover`: drop `PagePopoverContext`, and portal to the body.
  - `toast`: drop `useRestartHold`.
- **`lib/shortcuts.ts`**: copy the machinery and replace `DECLARED` with this app's list. Drop the Excalidraw and hotkey-field cases, and add
  `input, textarea` to `EDITOR`, which knows only `contenteditable`. It holds ⌘F, ⌘O, ⌘1, ⌘2, ⌘I, ⌘, and ⇧⌘S, and keeps `save` (⌘Enter): `textarea.tsx` compares
  with it, and without it every key typed in a textarea submits the form. Enter, Escape and ⌘V are **not** in it: as
  app-wide shortcuts they would cancel a button's click and a paste into a field. The grid handles Enter, and the form handles Escape and the
  `paste` event.
- **`src/index.css`** replaces `main.css`. Take lines 1-79 without JetBrains Mono, the typography plugin and the `short` and `cramped` variants; the
  tokens of `:root` and `.dark`; the transparent window; `@theme`; `@layer base`; the scrim rule; and the reduced-motion and
  reduced-transparency rules. From the utilities take `scrollbar-none`, `animate-materialize`, `animate-check-pop`, `drag-region`, `no-drag`. Leave the
  chart, code, comment, editor, unread, rim, plate and ember tokens.
- **Transparency is on by default, in both themes.** whisper-transcribe has it on dark only, so the light theme needs a tint of its own:
  `--page-tint: oklch(0.985 0 0)` at 72%. Change the selectors from `.dark[data-transparent]` to `[data-transparent]`, and keep the dark values. In the
  light transparent window `--muted-foreground` is `oklch(0.45 0 0)`: the usual one has 4.53:1 on a page with no transparency at all, so it has
  nothing to spare. Check both themes in the real window over a light and a dark wallpaper. Muted text must hold 4.5:1, and the text colour
  gives way before the transparency does.
- **`lib/stored-theme.ts`** applies the theme and transparency before the first paint. There a missing value means not transparent
  (`=== "true"`). Here it means transparent (`!== "false"`), or the first launch paints opaque and then changes.
- **`electron/main.ts`**: the window options above, 1180 × 780, at least 760 × 520. Remember its bounds (`restorableWindowState`). One instance
  only. Refuse navigation away from the page.
- **`electron/settings.ts`**: the `SettingsStore` shape of whisper-transcribe, for `theme`, `isTransparent` (default `true`), `libraryFolder`,
  `kindleFolder`, `windowState`.
- **`shared/ipc.ts`** and the preload: one list of channels, exposed one by one, never a generic `invoke`. This replaces `electron/api.d.ts`.
- **The shell**: a 48 px toolbar that drags the window, the page, and a 36 px status bar. A Settings dialog (⌘,) with Appearance: theme tiles and the
  Transparent window switch.
- **An app icon**, `build/icon.png`, 1024 px: one book on a plain ground. Remove the Windows and Linux targets from `electron-builder.json5`.
- **Docs**: copy `docs/design.md`, `docs/react.md`, `docs/typescript.md` and `docs/comments.md`, and cut what names a screen this app lacks: the glow,
  onboarding, wallpaper, avatars, Record, the editor bar, links and tabs. Write `CLAUDE.md`, `CONTEXT.md` (the words above) and
  `docs/invariants.md` (the four rules).
- **Tests**: add `vitest` with a `node` project for `electron/` and `shared/`, and a `jsdom` one for `src/`. Add `bun run test`.
- Dependencies: `@base-ui/react class-variance-authority clsx tailwind-merge tailwindcss @tailwindcss/vite tw-animate-css shadcn lucide-react
  motion @fontsource-variable/geist @tanstack/react-query react-hook-form @hookform/resolvers zod`, and for tests
  `vitest jsdom @testing-library/*`.

### PR 2: The Library

- **First run**: one screen asks where the books live, with `~/Books` filled in and a Choose button. The app creates that folder only when the user
  accepts it. When calibre's library exists, a ticked line offers "Copy in your books from calibre". It is `add(library_path)` and nothing
  more, and calibre's files are only read.
- **Settings gets Folders**, with the Library's path and Choose. PR 3 adds the Kindle folder. Choosing another folder only points the app there:
  nothing is moved or copied, and the line under the button says so. If the Library folder is gone, the page says where it was and
  offers Choose. It is never made again by itself.
- **`checkFolder`** guards both folders. It refuses:
  - a folder with calibre's `metadata.db` in it or above it, or that holds or is inside calibre's `library_path`: "This is calibre's own
    library. Choose another folder, and your books can be copied in."
  - a Library that is inside the Kindle folder or around it, and the other way round
  - the home folder or the top of a disk as the Library.

  A scan also never enters a folder that holds `metadata.db`, so a calibre library put there later is left alone. `add()` does enter it.
- **`epub.ts`**, `readEpub(path)`, with `yauzl` and `@xmldom/xmldom`. It reads `container.xml`, the OPF and the ZIP directory.
  - `container.xml` and the OPF may be 10 MB each and a cover 30 MB, by the size in the ZIP directory and before anything is unpacked. More is unreadable.
  - The OPF is decoded by its byte order mark or its declaration. Before parsing, comments and a `DOCTYPE` are blanked with as many spaces, and space before
    `<?xml` is skipped. The parser is given the prefixes `opf`, `dc`, `dcterms`, `xsi` and `calibre`, because some books use them undeclared. A fatal XML error makes
    a book unreadable. A bare `&` or an unknown entity stays as text.
  - A book is **locked** when the parser reports any other error, when the OPF declares entities of its own, or when a ZIP name is neither ASCII, nor flagged as UTF-8,
    nor valid UTF-8. The first two also have no text key.
  - ZIP names: a name without the UTF-8 flag is read as UTF-8 when its bytes are valid UTF-8, and else as CP437. macOS `zip` leaves the flag out. Bytes after the end of
    the ZIP are ignored. An `href` that does not decode, such as `50% off.xhtml`, is used as it is.
  - Element names are compared without their prefix. These books have both `<dc:description>` and `<description xmlns=…>`, and calibre writes
    `<opf:meta>`.
  - **Tidying**: one-line fields are trimmed and their runs of spaces become one. Every kind of line end in a description becomes `\n`. Tags are split at commas. The year `0101` is no date, the language `und` is
    no language, and empty is absent.
  - The title joins an EPUB 3 main title and subtitle with `: `, as calibre does. Otherwise an author edit would appear to change the title.
  - Authors are the creators with role `aut` or no role, and all creators when there is none. A creator is split at `&` and `;`. Series reads `calibre:series` first, then
    `belongs-to-collection`. Series and number are **one** field: a number without a
    name is no series, and a missing number is 1.
  - The cover is the image with `cover-image` in its `properties`, else the first that a `<meta name="cover">` names by id or by path, else the one in a
    file named `cover.*`.
  - The year is the first four digits of the publication date, or of a date without an event.
  - The description is HTML. The renderer turns it into plain text with paragraphs through `DOMParser`, which runs and loads nothing. The book's
    HTML is never put in the page.
  - **Text key**: SHA-1 over the CRC and size of each spine item, in order, then of every image file in the manifest except the cover's, sorted. The
    pictures matter: two comics can have the same pages and differ only in them. A book with no spine, or with a spine item
    or a picture that is not in the ZIP, has **no** text key, and no key matches nothing.
  - **Contents key**: SHA-1 over the name, CRC and size of every entry, sorted by name.
- **`library.ts`**, `scan()`: remove any `.bc-*.part`, walk the folder for `.epub`, skip names that start with a dot, and keep parsed books in memory by path, size
  and time. The app's own writes drop their entry. An EPUB with a broken ZIP or OPF is shown under its filename with a problem mark, a
  warning icon in the corner with the reason as its tooltip. It is never a crash and never hidden.
- **`add(paths)`**: files or folders. Each EPUB is copied to `Author/Title/Title - Author.epub` with `placeNew` and the original is left alone. A book whose contents
  key or text key the Library already has is skipped, so bringing in the same folder again is safe. The result says how many were added,
  already there, unreadable, and in a format that PR 5 will convert.
- **Names** (`safeName`): composed Unicode, first author only, `\ / : * ? " < > |` and control characters become `_`, no leading dot, no trailing dot or
  space, at most 80 characters a part, `Unknown` when empty. Names are compared composed and without case, and a clash takes ` (2)`. The book's
  own file is never a clash. An author folder that
  exists in another case is used as it is.
- **Watching**: `fs.watch` on the folder, settled for 500 ms, then a scan job. The renderer gets one "shelf changed" event and refetches.
- **Covers**: a `cover://` scheme. `cover://thumb/<contents key>` is a 480 px JPEG made with `nativeImage` and kept in `userData/covers`.
  `cover://full/<contents key>` is the original. A cover that `nativeImage` cannot decode is served as it is. Add `cover:` to `img-src`.
- **The page**:
  - Grid: covers at 2:3, title, author. List: small cover, title, author, series, added. ⌘1 and ⌘2 switch, and the choice is remembered.
  - Search (⌘F) filters as you type over title, authors, series and tags, without case or accents.
  - Sort by author, title or recently added. An author sorts by the last word of the first author's name, and `file-as` is not read. "Added" is when
    the book's folder was made.
  - A book without a cover gets a plain one with its title and author set on it.
  - Click selects, ⌘-click and ⇧-click select more, and nothing moves under the pointer. A right-click on a book outside the selection
    selects that book first. The right-click menu has Show in Finder and Move to Trash
    (`shell.trashItem`, after a confirm that names the book, or says how many).
  - Drop files anywhere, or press ⌘O. New books settle in with `animate-materialize`.
  - The empty Library is an invitation to drop books, not an error.
- **Status bar**: the total.

### PR 3: Sync to the Kindle

- **Finding it**: when a volume in `/Volumes` has `koreader/settings.reader.lua`, read `home_dir`, turn `/mnt/us` into the volume, and offer that folder. The user can
  choose any other that `checkFolder` allows. Watch `/Volumes`, and scan on mount and on window focus. The app never creates the Kindle folder: if it is
  not there, the Kindle is not connected.
- **`kindle.ts`**, `scan()`: remove any `.bc-*.part`, walk the folder, skip dot names and `.sdr`, and read each EPUB with `readEpub`. Keep the result in
  `userData/kindle.json` with the time and the folder it describes, so the Shelf still knows what is on the Kindle when it is unplugged. A file about
  another folder is ignored. Cache the covers of Kindle-only books during the scan.
  - **A pulled cable is not a fact about the books.** `ENXIO` or `ENODEV`, or a Kindle folder that is gone when a file fails or when the
    scan ends, stops the scan and leaves `kindle.json` as it was. Only a broken ZIP or OPF, or an error while the folder is still there, is unreadable.
- **`shelf.ts`**, `buildShelf`. Pairing is one to one, in path order:
  1. Same contents key.
  2. Of those left, the same text key.
  3. Of those left, the same full title and first author: another edition.
  4. What is left on the Kindle is only on the Kindle.

  | State | When | Icon in the corner | Sync |
  |---|---|---|---|
  | Unknown | no Kindle was ever seen for this Kindle folder | none | not possible |
  | Synced | same contents key | none | nothing |
  | Changed | same text key, other contents | arrows | overwrites it in place |
  | Missing | no pair | dashed circle | copies it |
  | Other edition | paired by name only | none, its menu says it | nothing |
  | Only on Kindle | no Library book | tablet | nothing |
  | Unreadable | the EPUB in the Library cannot be read | the problem mark of PR 2 | nothing, and it is not counted as missing |

  An unreadable EPUB on the Kindle is Only on Kindle, with its filename as the title and the problem mark. It is never overwritten, and it
  cannot be added to the Library.

  One corner is for the Kindle, and the bottom edge is for reading (PR 6). Each icon has a tooltip and a name for screen readers.

- **Sync** (⇧⌘S): one button in the toolbar that says what it will do: `Sync 5 books`, or `Up to date`. It always means everything, whatever is selected. It is one job:
  scan both sides, check the free space, then send one book at a time. A changed book keeps its path and goes through `replaceFile`. A new one is
  `Title - Author.epub` at the top of the Kindle folder, like the ones there now, through `placeNew`. Each cover's icon fades out as its book lands. It can be stopped
  between books. If the Kindle goes away, it stops, says so, and keeps what was sent. A book that fails for another reason is named at the end, and the
  rest still go.
- **The right-click menu**, for what is selected: Send to Kindle, off when nothing there is Missing or Changed; for another edition, Replace the Kindle's copy,
  with a confirm that names the book and says the reading position may move; for a Kindle-only book, Add to Library, which copies it in.
- **Status bar**: `15 books`, `3 not on Kindle`, `1 only on Kindle`. Each count is a button that filters to those books. On the right, the Kindle: free space and Eject, or
  `Last seen today at 19:05`. Before the first Kindle there is no missing count, the right side says `No Kindle yet`, and Sync is off with that as
  its tooltip.
- **Eject** is a job, `diskutil eject`. So it waits for the scan that its own click may have started by bringing the window forward.
- Packaging: `NSRemovableVolumesUsageDescription` in `electron-builder.json5`.

### PR 4: Edit details and covers

- **The panel** is on the right of the page, beside the grid, so the rest stays usable. Double-click, Enter, ⌘I or the toolbar button opens it. It stays open and
  follows the selection. Cover, Title, Authors (`A & B`), Series and number, Description, and under More: Publisher, Year, Language, Tags, and the ISBN to read.
  - Title and Authors are required. Authors are split at `&` and `;`, as in the reader. Language is a list of the standard two-letter codes, shown by name.
  - Save (⌘Enter) appears when something changed, and Escape drops the changes. Moving to another book saves. If that fails, the selection
    goes back to the book, with the changes and the error. Closing the window or quitting with changes asks first.
  - The panel also has the Kindle state in words, and the actions of the right-click menu as buttons.
  - Sync and Send save unsaved changes first. If that fails, nothing is sent.
  - Several books: how many, Send, and Look up (PR 5). Only on Kindle: the details, read-only, and Add to Library. Unreadable: the problem and Show
    in Finder. Locked: the fields are read-only, and one line says why.
  - The description is edited as plain text. It is written back as escaped `<p>` paragraphs, and only when the user changed it. Bold and links in it
    are then lost.
- **Cover**: drop an image on it, paste one, or choose a file. A paste with text in it stays a normal paste. The renderer decodes the image, fits it in 1600 × 2400 and
  sends it in the type that the book's cover has: JPEG, PNG or WebP, and JPEG for a book without one. So anything Chromium can read works, AVIF too. HEIC does not, and says so.
  A book whose cover is a GIF or SVG keeps it, and the panel says why.
- **`epub.ts`** gets **`writeEpub(from, to, changes, cover?)`**, with `yazl`. **It replaces the `<metadata>` element in the text of the OPF, and
  the bytes of the cover. The rest of the OPF, with the list of chapters, stays as it is, character for character.** Every other entry is copied with its name and time, and `mimetype`
  comes first and uncompressed. A locked book is refused. The rules:
  - The changes go through the reader's tidying first. Characters that XML does not allow, as a paste can bring, are dropped.
  - Title: one `dc:title`, before any other, in place of the main title and every subtitle. KOReader reads only the first.
  - Authors: one `dc:creator` each, in place of those that count as authors, with the role `aut` in EPUB 2.
  - Series: `calibre:series` and then `calibre:series_index`, in EPUB 2 and 3, in place of both kinds. KOReader looks there first and needs that order.
  - Year: the year alone, in place of the publication date. Language: an empty one becomes `und`, because an EPUB must have one.
  - Publisher, tags and description: the old ones go, and the new ones are added.
  - An element that goes takes its `refines` and its old sort name with it.
  - Cover: the new bytes go in the cover's own file, so pages that show it show the new one. Every
    `<meta name="cover">` is replaced by one that names it by id. Without a cover, `cover.jpg` is added, or the next free name, and one `<item>` goes in front of
    `</manifest>`, with `cover-image` in EPUB 3. **No page is ever added**, because that would move every reading position.
  - The identifiers are never touched. Fonts can be tied to one. So the ISBN is shown and not edited.
- **`library.update(id, changes)`**, one job:
  1. `writeEpub` into a temporary folder.
  2. Read the result back with `readEpub`. **All** of this must hold, or nothing is replaced and the panel says so:
     - The text key is the same.
     - Every entry but the OPF and the cover has the same name, CRC and size.
     - The OPF outside `<metadata>` is the same text, but for the `<item>` of an added cover and the name of the encoding.
     - Every changed field has its new value **after tidying**, every other field is what it was, and a new cover has the bytes that were sent.
  3. `replaceFile` over the original. **The change is now saved.** What follows is tidying, and if it fails the save still counts.
  4. Move it to where its new details put it. When the file is alone in a folder that is exactly `Author/Title` inside the Library, and the new folder does not
     exist or is the same one in another case, rename the folder and then the file. That keeps its added date. Otherwise move only the
     file, with `placeNew`'s rule for a taken name. Remove a folder that is left empty apart from `.DS_Store`, never the Library itself.
- The Kindle's copy is now Changed, so the next Sync sends it.

### PR 5: Convert and look up

- **`calibre.ts`** runs its commands with `execFile` and no shell, and with `CALIBRE_CONFIG_DIRECTORY` set to `userData/calibre`. Before the first command the app puts an empty
  `plugins/` there and a `tweaks.json` with `{"authors_split_regex": "(?!)", "maximum_cover_size": [10000, 10000]}`. Without it, calibre makes two authors of
  `Arkady and Boris Strugatsky` and shrinks a large cover. The user's own calibre settings are not read or changed. Without calibre in `/Applications` or `~/Applications`, converting and looking up are off, and one line
  says why.
- **Converting**: `add()` takes `mobi azw azw3 prc fb2 docx rtf odt lit` and runs `ebook-convert` into a temporary folder. In one folder, files with the same name are one
  book, and an EPUB wins over the others. The source is left alone. A converted book with the text key, or else the title and author, of a
  Library book is already there. Converting a book twice gives the same chapters, so this holds after the user changes its title. Adding
  calibre's library again now brings in its 3 MOBI-only books. A failure, such as a copy-protected book, is reported with its name.
- **Look up details**, in the panel: `fetch-ebook-metadata` with Google and Open Library, by title, author and ISBN. It shows each field as current and found, side by
  side. Only fields that are empty now start ticked. The found cover starts ticked only when the book has none, because it is usually
  smaller. Apply fills in the form, and Save writes it.
- **For several books**, the selected ones: the same search, one after another, saved without a review. So it is strict. The title up to a `:` or `(` and the last
  word of the first author must be the same. It fills in only an empty description and empty tags: the publisher, year and cover it
  finds are often another edition's. It can be stopped, and ends with `Filled in 4, no match for 1`.
- The status bar shows a running task and its progress.

### PR 6: Reading progress from KOReader

- **`koreader.ts`**, `readProgress(bookPath)`: parse `<name>.sdr/metadata.epub.lua` with a strict reader of KOReader's own format, and fall back to `.old`. It never runs
  Lua, and nothing is ever written to a `.sdr`. Gives percent and status.
- **Time read and last read**: copy `statistics.sqlite3` to a temporary folder, with its `-wal` if there is one, and sum the rows with the sidecar's
  `partial_md5_checksum`. Last read is the newest `last_open` of those rows, and not the time of the sidecar.
- **Shown**: a thin bar along the bottom edge of the cover while reading, a check there when Finished, and the percentage in the list. The panel says
  `Reading · 55% · 48 min read · last read 28 November`, or Finished, or On hold. Filters for Reading and Finished, and a sort by recently read. All of it
  is kept in `kindle.json`, so it shows when the Kindle is unplugged.
- **`refreshCovers(files)`**: the last step of every job that writes to the Kindle. Before a book is written, new or not, its path is noted in `kindle.json`
  as a cover to refresh. A new one too: KOReader keeps the row of a book that was deleted there. A scan with the Kindle there refreshes what is still noted, so a Sync that was stopped or unplugged is made good
  the next time. Copy `bookinfo_cache.sqlite3` to a temporary folder, delete the rows of those files,
  check the database, `replaceFile` it, and clear the notes. Skip it when a `-wal` is there. If it fails, the Sync still succeeded, and the message says how to
  refresh in KOReader.
  - A row's `directory` is the folder with `/Volumes/Kindle` turned into `/mnt/us`, and ends in a slash. Names are compared composed on both sides, because
    macOS lists `García` decomposed and KOReader stores it composed.
- When the `.sdr` holds its own cover or `custom_metadata.lua`, the panel says "KOReader shows its own cover for this book".

## Tests

EPUB fixtures are made in the test from a helper, `makeEpub({ … })`. No real book goes in the repo. Tests that run calibre are skipped when it is not
installed.

| Behaviour | File |
|---|---|
| Title with subtitle, several authors, both kinds of series, `<opf:meta>`, a description without `dc:`, year `0101`, no cover, EPUB 2 and 3 | `electron/test/epub.test.ts` |
| `Garc&#237;a`, the title `1984`, the ISBN `0441172717`, a `DOCTYPE` with entities | `electron/test/epub.test.ts` |
| Each field written and cleared in EPUB 2 and 3: every field reads back, the text key stays, every other entry is identical, `mimetype` is first | `electron/test/epub.test.ts` |
| Edited right: no cover, `cover.jpg` that nothing declares, a cover named by path, a cover whose file is missing, two items for one cover file, two `<meta name="cover">`, a subtitle first, two subtitles, `&` and `;` in an author, `Arkady and Boris Strugatsky`, a series without a number, `02` and `0`, only an editor, no title, Latin-1, a byte order mark, CDATA, `dc-metadata`, `<opf:package>`, a bare `&`, `>` in an attribute, `opf:` undeclared, `--` or `<metadata>` in a comment, a line before `<?xml`, a byte after the ZIP, `50% off.xhtml`, `&#13;` in the description | `electron/test/epub.test.ts` |
| Locked and not changed: a stray quote in an `<itemref>`, an `<item>` and a `<meta>`, entities in a `DOCTYPE`, a file name in CP866 | `electron/test/epub.test.ts` |
| What the form sends is tidied before it is compared: `Penguin ` with a space, two spaces in a title, U+2028, a NUL, a series without a number | `electron/test/epub.test.ts` |
| A GIF cover is refused. A new cover adds no page, and the unique identifier stays | `electron/test/epub.test.ts` |
| Two comics with the same pages and other pictures have other text keys. No spine, or a missing chapter or picture, gives no key | `electron/test/epub.test.ts` |
| A ZIP name `Bild-ä.jpg` without the UTF-8 flag is read right, and is still right after an edit | `electron/test/epub.test.ts` |
| A broken ZIP, a missing OPF, a huge OPF and a huge `container.xml` are problems, not crashes | `electron/test/epub.test.ts` |
| Names: reserved characters, trailing dots, long, empty, accents, clash, case-only change | `electron/test/files.test.ts` |
| `placeNew` never overwrites. `replaceFile` leaves the old file whole when the copy fails. A scan removes an old `.part` | `electron/test/files.test.ts` |
| Jobs run one after another, and one that fails does not stop the next | `electron/test/jobs.test.ts` |
| Folders: calibre's library, above it, inside it, the home folder, and the two folders in each other, for both sides | `electron/test/folders.test.ts` |
| Add copies and leaves the source and skips a duplicate. Two adds at once of two editions with one title keep both | `electron/test/library.test.ts` |
| A scan does not enter a folder with `metadata.db` | `electron/test/library.test.ts` |
| Every state of the table, no Kindle yet, unreadable on either side, books without a text key never pair by it, duplicates in the Library settle after one Sync, other editions are left alone | `electron/test/shelf.test.ts` |
| Sync overwrites in place, leaves `.sdr` and other files alone, stops when the folder goes | `electron/test/kindle.test.ts` |
| A Kindle that goes away during a scan leaves `kindle.json` as it was | `electron/test/kindle.test.ts` |
| A save and then a Sync at once sends the new version from its new path. Two saves of one book that both wait in the queue are both kept, also when its new folder has an accent. Eject waits for a scan | `electron/test/kindle.test.ts` |
| One bad file on the Kindle does not stop the scan | `electron/test/kindle.test.ts` |
| Edit keeps the original when the check after writing finds anything else changed | `electron/test/library.test.ts` |
| Edit moves the folder; a book at the top of the Library, alone in an author folder, beside another book, into a folder with only `.DS_Store`, a case-only change, and `T - S (2).epub` edited three times keeps its name | `electron/test/library.test.ts` |
| calibre: convert, `Arkady and Boris Strugatsky` in a DOCX stays one author, junk input, look up with no result, and calibre not installed | `electron/test/calibre.test.ts` |
| Bulk lookup turns down another title or author, and never touches a field that is filled | `electron/test/calibre.test.ts` |
| Sidecar reader: escapes, nesting, a cut-off file, fall back to `.old` | `electron/test/koreader.test.ts` |
| The cover cache loses only the given rows, `García` too, and keeps its settings. A Sync stopped after three of five books refreshes those three, then or at the next scan. A book deleted in KOReader and sent again is refreshed | `electron/test/koreader.test.ts` |
| Settings that are missing or broken fall back, and transparency is on, also before the first paint | `electron/test/settings.test.ts`, `src/lib/stored-theme.test.ts` |
| ⌘V in Title pastes, Enter on a dialog's button presses it, Escape in a field drops the changes, typing in Description does not save, and a right-click on another book selects it | `src/**/*.test.tsx` |
| Search, filters, counts, selection, the form sends only what changed, and moving away saves | `src/**/*.test.tsx` |

Each PR is also looked at in the running app, on light and dark, with the window transparent and not. PR 3 and PR 6 are tried on a FAT32 disk image first, and on the
real Kindle only when the user is there and says so.

## Decisions

| Decision | Why |
|---|---|
| "Import" is the Library folder and "export" is the Kindle folder | The request says books are copied into a folder and synced from it. |
| A new Library folder, and never calibre's own | Renaming files in calibre's folder breaks calibre's database. Copying leaves a way back. |
| `Author/Title/Title - Author.epub`, without calibre's `(27)` | The same layout. The number is a row in calibre's database, which this app does not have. |
| No database | The EPUB already holds the details. A second copy can disagree with it. |
| The app writes EPUBs itself | `ebook-meta` was the first choice, and each round of review found more books that it changes or damages in silence. One set of rules for reading and writing ends that. It is also faster, and editing no longer needs calibre. |
| One job at a time, for everything that touches book files | Simple to reason about, and a Sync takes seconds. The cost is that a save waits for a running Sync. |
| An edit that changes anything unexpected is refused | An edit that fails can be tried again, and a lost book cannot be brought back. |
| Pair by text, not by name or a saved list | It paired all 10 books, needs no memory, and proves that an overwrite cannot move the reading position. |
| Sync always means everything | One press, as asked. A book is nearly always selected, so a button that followed the selection would mostly say "Send 1 book". The menu sends a few. |
| calibre only converts and looks up | Those are hard to do well, and both commands work. |
| calibre's `metadata.opf` is not read | The EPUBs already hold the same details, and it would write the year 101 into one. |
| Authors sort by their last word | `file-as` is missing or wrong in 7 of 13 books. The cost is that Le Guin sorts under G. |
| A click selects and does not open the panel | The grid would move under the pointer, and the second click would hit another book. |
| Moving to another book saves | Losing typed changes is worse than saving them, and a dialog on every move is worse than both. |
| A bulk lookup fills in only descriptions and tags | They belong to the book. The rest belongs to an edition. |
| Sync never deletes from the Kindle | A book that is only on the Kindle may be the only copy. |
| Both "not on Kindle" and "only on Kindle" are shown | "Missing from your library" can mean either, and both are useful. |
| New books go flat into the Kindle folder | That is how it is now, and KOReader's home shows them at once. |
| Transparent in light too | The request is transparency by default, and the Mac may be in light. |
| A panel, not a dialog, to edit | You compare and move between books while you edit. `docs/design.md` asks for this. |
| Lookup uses two sources | 2 to 5 s against 47 s. |

## Left out

- **Reading books.** KOReader does it.
- **Renaming a book on the Kindle when its title changes.** KOReader would lose the place. It shows the title from inside the EPUB.
- **Deleting from the Kindle, and keeping a book off it.** A book deleted in KOReader comes back with the next Sync, unless it
  also leaves the Library. See whether that bothers after some use.
- **Undo, and a backup before an edit.** The edit is checked before it replaces the file, but a saved change is changed back by hand.
- **Formatting in descriptions, editing the ISBN, and replacing a GIF or SVG cover.**
- **Writing progress, status or ratings to KOReader.**
- **KOReader's `dir` and `hash` sidecar modes.** The Kindle uses `doc`. In the others, books sync and progress is not shown.
- **Keeping KOReader's own reading statistics together** when a title or author changes. KOReader starts a new row. This app adds the
  rows up.
- **PDF, comics, Windows, Linux, Kindles that connect over MTP, updates, signing.**
- **Tag browser, custom columns, news, a content server, plugins.**

## When it ships

- ADRs, in the PR that makes each one true: `0001-the-epub-is-the-truth.md` (PR 2), `0002-books-are-paired-by-their-text.md` (PR 3),
  `0003-the-app-writes-epubs-itself.md` (PR 4).
- Update `README.md`, `CONTEXT.md` and `docs/invariants.md` in each PR. `README.md` says "It runs offline"; from PR 5, looking up
  details sends a title, author and ISBN to Google and Open Library when the user asks.
- Delete this file with PR 6.
