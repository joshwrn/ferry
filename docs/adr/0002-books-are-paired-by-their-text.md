# Books on the Mac and the Kindle are paired by their text

The app has to know which file on the Kindle is which book in the Library. An edit changes the details,
the cover and the file name, and the user can have put a book on the Kindle with calibre or by hand.

A file on the Kindle is compared with the Library in this order, and each book is paired at most once:

1. The same **contents key**, a hash of every file in the EPUB: the book is synced.
2. The same **text key**, a hash of the chapters and the pictures without the cover: it has changed, and a
   Sync overwrites it where it is.
3. The same full title and first author: another edition. A Sync leaves it alone.
4. What is left is missing on the Kindle, or only there.

KOReader keeps the reading position in a folder beside the book, which it finds by the path, and stores it
as a place in the chapters. So a book with the same text can be overwritten without losing the place, and
one with other text cannot.

## Considered options

- **The file name.** It is made from the details, so an edit of the title would break the pair.
- **The identifier in the EPUB.** Many books have none, some editions share one, and calibre adds its own.
- **A list of what was sent.** It knows nothing of the books that were there before, and it is a second
  truth that can be wrong.

## Consequences

- A book that is renamed in the Library keeps its old file name on the Kindle.
- Two copies of one book in the Library make two on the Kindle.
- `kindle.json` in the app's data folder holds what the last scan found, so the marks stay when the Kindle
  is away. It can be deleted, and the next scan writes it again. Only the covers that KOReader still has to
  read again are then forgotten (`0004-reading-comes-from-koreaders-files.md`).
- A scan that the cable cuts off says nothing about the books, and changes nothing.
