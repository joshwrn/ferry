import { useState, type ReactElement, type ReactNode } from "react"
import type { Book, FoundCover } from "@shared/domain"

import { useCoverPictures } from "@/lib/found-covers"
import { cn } from "@/lib/utils"
import { BookCover } from "@/components/book-cover"
import { CoverPreview } from "@/components/details/cover-preview"
import { Skeleton } from "@/components/ui/skeleton"

const LargeCover = ({ option }: { option: FoundCover }): ReactElement => {
  const { small, large } = useCoverPictures(option)
  const [broken, setBroken] = useState<string>()
  return (
    <span className="relative block aspect-2/3 overflow-hidden rounded-lg bg-foreground/5 shadow-edge">
      {!small && !large && (
        <Skeleton className="absolute inset-0 rounded-none bg-foreground/10" />
      )}
      {small && (
        <img
          src={small}
          alt=""
          className="absolute inset-0 size-full object-cover"
        />
      )}
      {large && large !== broken && (
        <img
          src={large}
          alt=""
          className="absolute inset-0 size-full animate-in object-cover duration-200 fade-in"
          // A website can answer with something else, and the small one is still good.
          onError={() => setBroken(large)}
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
  chosen: FoundCover | null
}): ReactElement => (
  // A low window keeps room for the other covers below it.
  <div className="mx-auto w-full max-w-[calc((100vh-18rem)/2)] shrink-0">
    {chosen ? (
      <LargeCover option={chosen} />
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
      // The arrow keys then stop with the whole tile above the fade. Chromium ignores a scroll padding on
      // the fieldset.
      className="peer absolute inset-0 scroll-mt-2 scroll-mb-7 opacity-0"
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
  option: FoundCover
  label: string
  isChosen: boolean
  onChoose: () => void
  onBroken: () => void
}): ReactElement => (
  <Tile label={label} isChosen={isChosen} onChoose={onChoose}>
    <span className="block aspect-2/3 overflow-hidden rounded-md bg-foreground/5 shadow-edge">
      <CoverPreview address={option.preview} onBroken={onBroken} />
    </span>
  </Tile>
)

const TILES_PER_ROW = 4

/** With the cover that the book has. */
const MIN_TILES = 3 * TILES_PER_ROW

/** The cover that the book has, and those that a search found. */
export const CoverChoice = ({
  book,
  options,
  isSearching,
  chosen,
  onChoose,
  onBroken,
}: {
  book: Book
  options: FoundCover[]
  /** More of them can still come. */
  isSearching: boolean
  /** Null keeps the cover that the book has. */
  chosen: FoundCover | null
  onChoose: (option: FoundCover | null) => void
  /** The picture of this one cannot be shown. */
  onBroken: (option: FoundCover) => void
}): ReactElement => (
  <fieldset
    aria-label="Cover"
    // The padding is for the outline of a tile, which would otherwise be cut off.
    className="-mx-2 -mt-2 -mb-4 min-h-0 overflow-y-auto [mask-image:linear-gradient(to_top,transparent,black_1.5rem)] px-2 pt-2 pb-6"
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
      {options.map((option, index) => (
        <FoundTile
          key={option.address}
          option={option}
          label={`Cover ${index + 1}, from ${option.source}`}
          isChosen={chosen?.address === option.address}
          onChoose={() => onChoose(option)}
          onBroken={() => onBroken(option)}
        />
      ))}
      {isSearching &&
        Array.from(
          { length: Math.max(TILES_PER_ROW, MIN_TILES - 1 - options.length) },
          (_, index) => (
            <Skeleton
              key={index}
              className="aspect-2/3 rounded-md bg-foreground/10"
            />
          ),
        )}
    </div>
    {isSearching && (
      <p role="status" className="sr-only">
        Searching for covers…
      </p>
    )}
  </fieldset>
)
