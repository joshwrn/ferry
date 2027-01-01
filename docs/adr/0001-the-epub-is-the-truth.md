# The EPUB is the truth, and there is no database

calibre keeps its details in a database beside the books, and a copy of them in each EPUB. The two can
disagree: an edit in calibre reaches the EPUB only when the book is exported. A Kindle shows what is in
the EPUB.

Better Calibre keeps nothing about a book outside the book. It reads the details, the cover and the keys
from each EPUB, and makes the folders and the file name from them. It never reads a name back as a
detail. A scan reads every book again when the app starts, and after that only the files that changed.

## Considered options

- **Work in calibre's own library.** Renaming a file there breaks calibre's database. Copying the books
  into a folder of our own leaves calibre as it was, which is also the way back.
- **A cache of the details on disk.** Reading a few hundred EPUBs takes about a second, because only the
  directory of the ZIP and one or two small files are read. A cache would save that second and add a
  second copy that can be wrong.

## Consequences

- Any program can change the folder while the app is open, and the app shows it.
- A detail that an EPUB cannot hold has no place in this app.
- Everything in the app's data folder except `settings.json` can be deleted. Only the chosen view and
  order are lost.
- The date a book was added is the age of its folder, because an edit replaces the file. Two editions in
  one folder have one date.
