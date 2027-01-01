# Invariants: do not break these

1. **The EPUB is the truth.** There is no database. Names and folders are made from the EPUB's details
   and never read back as details (`docs/adr/0001-the-epub-is-the-truth.md`). Everything in `userData` except `settings.json` can be deleted and
   is rebuilt. That forgets how the window shows the books (grid or list, and the order), and no more.
2. **A book file is replaced whole or not at all.** A new file is written beside its place under a
   temporary name, flushed, and renamed. One function is allowed to overwrite a book, and one never does.
3. **A book on the Kindle is overwritten only by a book with the same text key**, and never renamed,
   moved or deleted. KOReader finds the reading position by the path, and stores it as a place in the
   chapters. The one exception is "Replace the Kindle's copy", which the user confirms
   (`docs/adr/0002-books-are-paired-by-their-text.md`). The app never makes the Kindle folder: when it is
   not there, the Kindle is not connected.
4. **One job touches book files at a time.** A job looks at the disk after it starts, never before. Only
   the covers are read outside a job, because the page cannot wait for them.
5. **The page cannot name a file.** It sends the number that main gave to a book, and main looks up the
   path.
6. **A book's own HTML is never put in the page.**
