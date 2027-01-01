import { useState, type ReactElement } from "react"
import { TriangleAlertIcon } from "lucide-react"
import type { Book } from "@shared/domain"

import { cn } from "@/lib/utils"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip"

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
}: {
  book: Book
  isSmall: boolean
}): ReactElement => (
  <span
    className={cn(
      "flex size-full flex-col justify-between overflow-hidden text-white",
      book.problem ? "bg-neutral-500" : clothOf(book.name),
      !isSmall && "border-l-6 border-black/20 p-3",
    )}
  >
    {!isSmall && (
      <>
        <span
          dir="auto"
          className={cn(
            "line-clamp-5 text-left text-sm leading-snug font-medium wrap-anywhere",
            book.problem && "pr-6",
          )}
        >
          {book.name}
        </span>
        <span className="line-clamp-2 text-xs wrap-anywhere text-white/80">
          {book.details.authors.join(", ")}
        </span>
      </>
    )}
  </span>
)

/** The cover of a book at 2:3, with what is wrong with the book in its corner. */
export const BookCover = ({
  book,
  isSmall = false,
  className,
}: {
  book: Book
  isSmall?: boolean
  className?: string
}): ReactElement => {
  const [failedKey, setFailedKey] = useState<string | null>(null)
  const hasPicture = book.coverKey !== null && book.coverKey !== failedKey

  return (
    <span
      className={cn(
        "relative block aspect-2/3 w-full shrink-0 overflow-hidden bg-muted shadow-edge ring-1 ring-foreground/5",
        isSmall ? "rounded-[3px]" : "rounded-md",
        className,
      )}
    >
      {hasPicture ? (
        <img
          src={`cover://thumb/${book.coverKey}`}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => setFailedKey(book.coverKey)}
          className="size-full object-cover"
        />
      ) : (
        <PlainCover book={book} isSmall={isSmall} />
      )}
      {book.problem && !isSmall && <ProblemMark problem={book.problem} />}
    </span>
  )
}

export const ProblemMark = ({
  problem,
  className,
}: {
  problem: string
  className?: string
}): ReactElement => (
  <Tooltip>
    <TooltipTrigger
      render={
        <span
          role="img"
          aria-label={problem}
          className={cn(
            "absolute top-1.5 right-1.5 flex size-6 items-center justify-center rounded-full bg-black/60 text-white",
            className,
          )}
        />
      }
    >
      <TriangleAlertIcon className="size-3.5" />
    </TooltipTrigger>
    <TooltipContent>{problem}</TooltipContent>
  </Tooltip>
)
