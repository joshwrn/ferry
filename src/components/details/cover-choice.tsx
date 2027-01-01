import { useState, type ReactElement, type ReactNode } from "react"
import type { Book } from "@shared/domain"

import { usePreview, type CoverOption } from "@/lib/found-covers"
import { cn } from "@/lib/utils"
import { BookCover } from "@/components/book-cover"
import { Button } from "@/components/ui/button"

/** Two rows, with the cover that the book has now. */
const FIRST_SHOWN = 11
/** A button that shows one more row is not worth its place. */
const MAX_UNCUT = FIRST_SHOWN + 6

const Tile = ({
  label,
  isChosen,
  onChoose,
  children,
}: {
  label: string
  isChosen: boolean
  onChoose: () => void
  children: ReactNode
}): ReactElement => (
  <label title={label} className="relative flex flex-col gap-1.5">
    <input
      type="radio"
      name="cover"
      aria-label={label}
      checked={isChosen}
      onChange={onChoose}
      className="peer absolute inset-0 opacity-0"
    />
    <span
      className={cn(
        "block rounded-md outline-offset-2 peer-checked:outline-2 peer-checked:outline-primary peer-focus-visible:ring-7 peer-focus-visible:ring-ring/50",
        !isChosen && "hover:opacity-80",
      )}
    >
      {children}
    </span>
  </label>
)

const FoundTile = ({
  option,
  label,
  isChosen,
  onChoose,
  onBroken,
}: {
  option: CoverOption
  label: string
  isChosen: boolean
  onChoose: () => void
  onBroken: () => void
}): ReactElement => {
  const { data, isError } = usePreview(option.preview)
  return (
    <Tile label={label} isChosen={isChosen} onChoose={onChoose}>
      <span className="block aspect-2/3 overflow-hidden rounded-md bg-foreground/5 shadow-edge">
        {(data || isError) && (
          <img
            // What could not be downloaded fails here, like what is no picture.
            src={data ?? "data:,"}
            alt=""
            className="size-full animate-in object-cover duration-200 fade-in"
            onError={onBroken}
          />
        )}
      </span>
    </Tile>
  )
}

/** The cover that the book has, and those that a search found. */
export const CoverChoice = ({
  book,
  options,
  chosen,
  onChoose,
  onBroken,
}: {
  book: Book
  options: CoverOption[]
  /** Null keeps the cover that the book has. */
  chosen: CoverOption | null
  onChoose: (option: CoverOption | null) => void
  /** The picture of this one cannot be shown. */
  onBroken: (option: CoverOption) => void
}): ReactElement => {
  const [isShowingAll, setShowingAll] = useState(false)
  const shown =
    isShowingAll || options.length <= MAX_UNCUT
      ? options
      : options.slice(0, FIRST_SHOWN)
  return (
    <fieldset className="flex flex-col gap-3 pb-4">
      <legend className="mb-2 text-xs text-muted-foreground">Cover</legend>
      <div className="grid grid-cols-6 gap-3">
        <Tile
          label="Keep the cover it has now"
          isChosen={chosen === null}
          onChoose={() => onChoose(null)}
        >
          <span className="relative block">
            {/* Small has no text, which the label would cover. */}
            <BookCover book={book} isSmall className="rounded-md" />
            <span className="absolute bottom-1.5 left-1.5 rounded-full bg-black/60 px-2 py-0.5 text-xs text-white">
              Now
            </span>
          </span>
        </Tile>
        {shown.map((option, index) => (
          <FoundTile
            key={option.id}
            option={option}
            label={`Cover ${index + 1}, from ${option.source}`}
            isChosen={chosen?.id === option.id}
            onChoose={() => onChoose(option)}
            onBroken={() => onBroken(option)}
          />
        ))}
      </div>
      {shown.length < options.length && (
        <Button
          variant="ghost"
          size="sm"
          className="self-center"
          onClick={() => setShowingAll(true)}
        >
          Show all {options.length} covers
        </Button>
      )}
    </fieldset>
  )
}
