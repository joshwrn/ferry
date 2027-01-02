import { useState, type ReactElement } from "react"
import { CheckIcon } from "lucide-react"
import type { Book, Reading } from "@shared/domain"

import { progressOf, STATUS_TEXTS } from "@/lib/describe-reading"
import { cn } from "@/lib/utils"
import { BookMarks, MarkIcon, marksOf } from "@/components/book-marks"

/** Cloth for the books that have no cover. Each holds white text at 4.5:1 or better. */
const CLOTHS = [
  "bg-[oklch(0.42_0.06_25)]",
  "bg-[oklch(0.42_0.05_70)]",
  "bg-[oklch(0.42_0.05_150)]",
  "bg-[oklch(0.42_0.05_210)]",
  "bg-[oklch(0.42_0.06_265)]",
  "bg-[oklch(0.42_0.05_330)]",
]

/** The same book always gets the same cloth. */
const clothOf = (name: string): string | undefined => {
  let sum = 0
  for (const character of name) sum += character.codePointAt(0) ?? 0
  return CLOTHS[sum % CLOTHS.length]
}

const PlainCover = ({
  book,
  isSmall,
  hasMarks,
}: {
  book: Book
  isSmall: boolean
  hasMarks: boolean
}): ReactElement => (
  <span
    className={cn(
      "flex size-full flex-col justify-between overflow-hidden text-left text-white",
      book.problem ? "bg-neutral-500" : clothOf(book.name),
      !isSmall && "border-l-6 border-black/20 p-3",
    )}
  >
    {!isSmall && (
      <>
        <span
          dir="auto"
          className={cn(
            // Always room for one mark, or the title would wrap anew as its mark fades out.
            "line-clamp-5 text-sm leading-snug font-medium wrap-anywhere",
            hasMarks && "pr-6",
            hasMarks && marksOf(book).length > 1 && "pr-13",
          )}
        >
          {book.name}
        </span>
        <span
          className={cn(
            "line-clamp-2 text-xs wrap-anywhere text-white/80",
            hasMarks && book.reading?.status === "finished" && "pr-6",
            hasMarks && book.reading?.status === "reading" && "pb-2",
          )}
        >
          {book.details.authors.join(", ")}
        </span>
      </>
    )}
  </span>
)

/** How far the book is, along the bottom of its cover. */
const ReadingMark = ({
  reading,
}: {
  reading: Reading
}): ReactElement | null => {
  if (reading.status === "finished")
    return (
      <span className="absolute right-1.5 bottom-1.5">
        <MarkIcon
          mark={{ icon: CheckIcon, label: STATUS_TEXTS.finished }}
          isOnCover
        />
      </span>
    )
  const progress = progressOf(reading)
  if (progress === null) return null
  return (
    <span className="absolute inset-x-1.5 bottom-1.5 h-2 rounded-full bg-black/60 p-0.5 backdrop-blur-sm">
      <span
        className="block h-full rounded-full bg-white"
        style={{ width: `${progress * 100}%` }}
      />
    </span>
  )
}

/** The cover of a book at 2:3. */
export const BookCover = ({
  book,
  isSmall = false,
  hasMarks = false,
  newCover = "",
  className,
}: {
  book: Book
  isSmall?: boolean
  /** Shows how far it is read, and in the corner what is not as it should be. */
  hasMarks?: boolean
  /** The address of a picture that takes the place of the cover. */
  newCover?: string
  className?: string
}): ReactElement => {
  const [failedKey, setFailedKey] = useState<string | null>(null)
  const ownCover =
    book.coverKey !== null && book.coverKey !== failedKey
      ? `cover://thumb/${book.coverKey}`
      : ""
  const picture = newCover || ownCover

  return (
    <span
      className={cn(
        "relative block aspect-2/3 w-full shrink-0 overflow-hidden bg-muted shadow-edge ring-1 ring-foreground/5",
        isSmall ? "rounded-[3px]" : "rounded-md",
        className,
      )}
    >
      {picture ? (
        <img
          src={picture}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailedKey(book.coverKey)}
          className="size-full object-cover"
        />
      ) : (
        <PlainCover book={book} isSmall={isSmall} hasMarks={hasMarks} />
      )}
      {hasMarks && (
        <BookMarks
          book={book}
          isOnCover
          className="absolute top-1.5 right-1.5"
        />
      )}
      {hasMarks && book.reading && <ReadingMark reading={book.reading} />}
    </span>
  )
}
