import { useState, type ReactElement, type ReactNode } from "react"
import type { Book } from "@shared/domain"

import {
  useLargePicture,
  usePreview,
  type CoverOption,
} from "@/lib/found-covers"
import { cn } from "@/lib/utils"
import { BookCover } from "@/components/book-cover"
import { Button } from "@/components/ui/button"

/** Three rows, with the cover that the book has now. */
const FIRST_SHOWN = 11
/** A button that shows one more row is not worth its place. */
const MAX_UNCUT = FIRST_SHOWN + 4

const FoundCover = ({ option }: { option: CoverOption }): ReactElement => {
  const { small, large } = useLargePicture(option)
  return (
    <span className="relative block aspect-2/3 overflow-hidden rounded-lg bg-foreground/5 shadow-edge">
      {small && (
        <img
          src={small}
          alt=""
          className="absolute inset-0 size-full object-cover"
        />
      )}
      {large && (
        <img
          src={large}
          alt=""
          className="absolute inset-0 size-full animate-in object-cover duration-200 fade-in"
        />
      )}
    </span>
  )
}

/** The cover that the book will have. */
export const ChosenCover = ({
  book,
  chosen,
}: {
  book: Book
  /** Null is the cover that the book has. */
  chosen: CoverOption | null
}): ReactElement => (
  // A low window keeps room for the other covers below it.
  <div className="mx-auto w-full max-w-[calc((100vh-18rem)/2)] shrink-0">
    {chosen ? (
      // The large picture of the one before would otherwise stay until this one has its own.
      <FoundCover key={chosen.id} option={chosen} />
    ) : (
      <BookCover book={book} className="rounded-lg" />
    )}
  </div>
)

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
    <fieldset
      aria-label="Cover"
      // The padding is for the outline of a tile, which would otherwise be cut off.
      className="-mx-2 -mt-2 min-h-0 overflow-y-auto [mask-image:linear-gradient(to_top,transparent,black_1.5rem)] px-2 pt-2 pb-6"
    >
      <div className="grid grid-cols-4 gap-2">
        <Tile
          label="Keep the cover it has now"
          isChosen={chosen === null}
          onChoose={() => onChoose(null)}
        >
          <span className="relative block">
            {/* Small has no text, which the label would cover. */}
            <BookCover book={book} isSmall className="rounded-md" />
            <span className="absolute bottom-1 left-1 rounded-full bg-black/60 px-1.5 py-0.5 text-[0.6875rem] leading-none text-white">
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
          className="mx-auto mt-2 flex"
          onClick={() => setShowingAll(true)}
        >
          Show all {options.length} covers
        </Button>
      )}
    </fieldset>
  )
}
