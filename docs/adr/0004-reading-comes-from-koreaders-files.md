# Reading comes from KOReader's own files

The app shows how far each book is. KOReader knows that, and has nothing to ask it with while the Kindle is
connected as a disk. So the app reads the files that KOReader leaves there:

- The **sidecar** beside each book has the status and the progress. It is a Lua program that returns a table.
  `electron/lua-table.ts` reads the few forms that KOReader writes and refuses everything else. It runs
  nothing, because a file on a disk that anybody can write to must not become code on the Mac.
- `statistics.sqlite3` has how long and when a book was read. KOReader starts a new row when the title
  changes, so the app adds up the rows that have the checksum in the sidecar. The file time of a sidecar
  would be wrong by hours, because the Kindle writes it in UTC and a Mac takes it for local time.

Databases are opened as copies, because SQLite writes beside the file that it opens.

There is one file that the app does change. KOReader keeps the cover and the title of each book in
`bookinfo_cache.sqlite3`, by folder and name, and never sees that a book has changed. After a Sync it would
show the old cover for ever. So the rows of the books that were sent are deleted, which is what "Refresh" in
KOReader does. The copy is changed, checked, and put in place whole. The books are noted in `kindle.json`
before they are written, so a Sync that was cut off is made good by the next scan.

KOReader does not run while the Kindle is a disk: its start script turns that off. That is read in its source
and was not tried. So when it has left an unfinished write beside the database, the app leaves both alone,
and tries again the next time the Kindle is connected.

## Considered options

- **A plugin in KOReader.** It could tell more, and it would be a second program to install and keep working.
- **Writing the progress or the status back.** There is no need for it, and it risks the reading position.
- **Leaving the old covers**, with a line that says to refresh them by hand. That is what still happens when
  the cache cannot be changed, and it is a chore after every Sync.

## Consequences

- KOReader can change its files with any version. What cannot be read is left out, and the books still show
  and sync.
- It can also keep its sidecars in one folder away from the books. The app does not look there, and then
  shows no reading.
- KOReader shows a cover or a title that the user chose in KOReader itself before those in the book. The app
  does not say so. A line about it stood in the panel, and it explained nothing to someone who had no use for it.
