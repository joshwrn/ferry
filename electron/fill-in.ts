import type {
  Details,
  EditableDetails,
  FoundDetails,
} from "../shared/domain.ts"

/** Letters and digits alone, without accents and case. */
const plain = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()

/** The title and the subtitle. A search often adds the series in brackets. */
const titleParts = ({ title }: EditableDetails): [string, string] => {
  const [main = "", ...rest] = (title ?? "").replace(/\(.*/, "").split(":")
  return [plain(main), plain(rest.join(" "))]
}

/** A search adds or leaves out a subtitle, and two books of one series can differ only there. */
const isSameTitle = (one: EditableDetails, other: EditableDetails): boolean => {
  const [main, subtitle] = titleParts(one)
  const [otherMain, otherSubtitle] = titleParts(other)
  return (
    main !== "" &&
    main === otherMain &&
    (subtitle === otherSubtitle || !subtitle || !otherSubtitle)
  )
}

const lastName = ({ authors }: EditableDetails): string =>
  plain(authors[0] ?? "")
    .split(" ")
    .at(-1) ?? ""

const isSameBook = (one: EditableDetails, other: EditableDetails): boolean =>
  isSameTitle(one, other) &&
  lastName(one) !== "" &&
  lastName(one) === lastName(other)

/** What a search found that a book does not have. Null when it found another book, or nothing that is
 * missing. Only what belongs to the book itself: a publisher or a year often belongs to another edition. */
export const missingDetails = (
  details: Details,
  found: FoundDetails,
): Partial<EditableDetails> | null => {
  if (!isSameBook(details, found.details)) return null
  const { description, tags } = found.details
  const missing = {
    ...(details.description === null && description && { description }),
    ...(details.tags.length === 0 && tags.length > 0 && { tags }),
  }
  return Object.keys(missing).length > 0 ? missing : null
}
