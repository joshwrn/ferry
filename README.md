# Ferry

A Mac app that carries EPUBs between the Mac and KOReader on a Kindle. It keeps them in an organised folder, as
calibre does, and edits their details and covers.
It is built with Electron, Vite, React and TypeScript. There is no server, and it works without the internet.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/ferry-dark.png" />
  <img src="docs/images/ferry-light.png" alt="Ferry: the covers of the Library, and the details of one book beside them" />
</picture>

```bash
bun install
bun run dev
```

| Command             | What it does                                     |
| ------------------- | ------------------------------------------------ |
| `bun run dev`       | Runs the app with hot reload                     |
| `bun run build`     | Typechecks, then builds `dist/`, `dist-electron/` |
| `bun run start`     | Runs the last build                              |
| `bun run dist`      | Builds, then packages the app into `release/`    |
| `bun run typecheck` | Typechecks everything                            |
| `bun run test`      | Runs the tests, on Electron's own Node           |
| `bun run lint`      | Runs Biome's linter                              |
| `bun run format`    | Formats with Biome                               |

On the first launch the app asks where the books live, and offers to copy them in from calibre. Each book
goes to `Author/Title/Title - Author.epub`. Calibre's own library is only read.

Connect a Kindle with KOReader, and the app offers the folder that KOReader opens on. **Sync** sends every
book that is missing there or has changed. It never deletes one.

Click a book to edit its details and its cover. They are saved in the EPUB itself, and the next Sync
sends them to the Kindle. For a new cover, click the old one, drop a picture on it (from Finder or from a
website), or paste one.

With the Kindle connected, the app also shows what KOReader knows: which books you are reading and how far you
are, how long that took, and which ones you have finished. It only reads this, and remembers it when the Kindle
is away.

With [calibre](https://calibre-ebook.com) in the Applications folder, the app uses its commands for two more things:

- **Other formats**: a MOBI, AZW3, FB2, Word or RTF file is converted to an EPUB when you add it.
- **Look up details**: finds the description and more of a book, in several editions, and many covers to choose from. It sends the
  title, the authors and the ISBN to Google, and the title and the first author to Open Library and Apple Books. With several books selected, it fills in missing descriptions and tags by itself.

The app uses the internet only for that, to get a cover that you drop from a website, and for **Check for
Updates…** in the Ferry menu and in Settings, which asks GitHub for the latest version. It never checks by itself. **Find on
Goodreads**, in the menu of a book, opens your browser on a search for its title.

What it leaves to others: reading (KOReader does that), formats other than EPUB, deleting books from the Kindle,
and a Kindle that connects without showing up as a disk. A book that you delete in KOReader comes back with the
next Sync, unless you also take it out of the Library.

Where the code is:

- `electron/`: the main process, which does all the work
- `shared/`: the types and channels that both sides use
- `src/`: the React app
- `docs/`: how it looks, how it is written, what must not break, and why it is so (`docs/adr/`)
