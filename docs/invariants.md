# Invariants: do not break these

1. **The EPUB is the truth.** There is no database. Names and folders are made from the EPUB's details
   and never read back as details (`docs/adr/0001-the-epub-is-the-truth.md`). Everything in `userData` except `settings.json` can be deleted and
   is rebuilt. That forgets how the window shows the books (grid or list, and the order), and which covers
   KOReader still has to read again, and no more.
2. **A book file is replaced whole or not at all.** A new file is written beside its place under a
   temporary name, flushed, and renamed. One function is allowed to overwrite a book, and one never does.
   The one that does looks again right before the rename, and leaves a book alone that has changed since.
3. **A book on the Kindle is overwritten only by a book with the same text key**, and never renamed,
   moved or deleted. KOReader finds the reading position by the path, and stores it as a place in the
   chapters. The one exception is "Replace the Kindle's copy", which the user confirms
   (`docs/adr/0002-books-are-paired-by-their-text.md`). The app never makes the Kindle folder: when it is
   not there, the Kindle is not connected. A Sync never deletes a book that is only on the Kindle, because
   it can be the only copy. A change to any of this is tried on a FAT32 disk image before a real Kindle.
4. **One job touches book files at a time.** A job looks at the disk after it starts, never before. Only
   the covers are read outside a job, because the page cannot wait for them.
5. **The page cannot name a file.** It sends the number that main gave to a book, and main looks up the
   path.
6. **A book's own HTML is never put in the page.**
7. **An edit changes the details and the cover, and nothing else.** The new file is read back and compared
   before it takes the place of the old one (`docs/adr/0003-the-app-writes-epubs-itself.md`).
8. **What the user typed is kept until it is in the book, or until they drop it.** A save that fails gives
   it back, also when the user has gone to another book or the Library is away (`src/lib/editor.ts`).
9. **The internet is used only when the user asks for something from it.** To look up or fill in details,
   calibre asks Google, with the title (or the file name of a book without one), the authors and the ISBN, and
   nothing else (`electron/calibre.ts`). For covers to choose from, main sends the title (or the file name)
   and the first author to Apple Books and Open Library (`electron/find-covers.ts`), and gets the pictures that
   they and Google name. For a picture that the user drops from a website, main
   asks for the addresses that came with it, without cookies (`electron/picture.ts`). "Find on Goodreads"
   opens the browser on a search for the title (or the file name), and the app itself asks Goodreads nothing (`electron/goodreads.ts`). "Check for Updates…"
   asks GitHub for the latest release, and sends nothing about the user or the books (`electron/updates.ts`).
10. **KOReader's files are read and not written, but for its cache of covers**, which loses the rows of the
    books that were sent. Nothing that KOReader wrote is ever run
    (`docs/adr/0004-reading-comes-from-koreaders-files.md`).
