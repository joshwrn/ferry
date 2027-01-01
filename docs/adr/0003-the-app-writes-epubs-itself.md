# The app writes EPUBs itself

An edit goes into the EPUB, because the EPUB is the truth (`0001-the-epub-is-the-truth.md`). The first
choice was calibre's `ebook-meta`, which was right on every book in the common case. Then, on copies, it
changed more than was asked, and reported no error:

- It split `Arkady and Boris Strugatsky` into two people, also when only the title was edited.
- It made large covers smaller, and drew a cover for a book that had none.
- It renamed a picture with an accent in its name and not the link to it, so the picture was lost.

So `electron/epub/write.ts` does it, by the same rules that the app reads with. It replaces the text of the
`<metadata>` element and the bytes of the cover. All the rest of the package document stays as it is,
character for character, but for the line that lists an added cover and the name of the encoding. Every
other file in the EPUB is copied with its bytes unchanged.

The copy is then read back and compared with the book. The text key, every other file and the rest of the
package document must be the same, and each detail must have the value that was asked for. Otherwise the
edit is refused, and the book is as it was.

## Considered options

- **`ebook-meta`.** It is well known and handles many formats. This app needs one format, and it must be able
  to promise that an edit never moves a reading position. calibre would also have to be there to edit at all.
- **Parse the package document and write all of it again.** That is less code. It also changes line ends,
  entities and prefixes in the list of chapters, and then nothing can prove that the list is still right.
- **Write first and keep a backup.** Nobody looks at a backup until the book is needed, which can be a year
  later.

## Consequences

- A book in which the `<metadata>` cannot be told from the rest with certainty is locked: it can be read and
  sent, and not edited.
- A new cover takes the place of the old one under the same name, in the same type. A book without a cover
  gets a file and no page for it, because a page would move every reading position.
- A cover that is a GIF or an SVG cannot be replaced.
- The description is edited as plain text, so bold and links in it are lost when it is changed.
- The ISBN cannot be edited. Fonts in a book can be locked with its identifier.
