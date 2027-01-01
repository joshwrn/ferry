import { useState, type ReactElement, type ReactNode } from "react"
import {
  ArrowRightIcon,
  CircleCheckIcon,
  Loader2Icon,
  SearchXIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from "lucide-react"
import type { Book, FoundCover } from "@shared/domain"

import type { Changes } from "@/lib/details-values"
import type { Picture } from "@/lib/fit-cover"
import { useFoundCovers } from "@/lib/found-covers"
import { isOtherBook, useMatches, type Finding } from "@/lib/look-up"
import { reasonOf } from "@/lib/reason"
import { cn } from "@/lib/utils"
import { ChosenCover, CoverChoice } from "@/components/details/cover-choice"
import { OtherMatches } from "@/components/details/other-matches"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

const textForUse = (details: number, hasCover: boolean): string => {
  const some = details === 1 ? "1 detail" : `${details} details`
  if (!hasCover) return details === 0 ? "Use details" : `Use ${some}`
  return details === 0 ? "Use cover" : `Use cover and ${some}`
}

const COLUMNS =
  "grid grid-cols-[6.5rem_minmax(0,1fr)_1rem_minmax(0,1fr)] gap-x-2"

const Value = ({
  value,
  className,
}: {
  value: string
  className?: string
}): ReactElement => (
  <span className={cn("rounded-lg px-3 py-2 transition-colors", className)}>
    <span dir="auto" className="line-clamp-6 wrap-anywhere whitespace-pre-line">
      {/* Without empty lines, or the dots for what is left out can stand alone on one. */}
      {value.replace(/\n+/g, "\n") || "None"}
    </span>
  </span>
)

/** One detail: what the book has now, and what the search found. */
const Row = ({
  finding: { label, now, found },
  isTaken,
  onTake,
}: {
  finding: Finding
  isTaken: boolean
  onTake: (isTaken: boolean) => void
}): ReactElement => (
  <label className={`${COLUMNS} group items-start py-2`}>
    <span className="flex gap-2.5 py-2">
      <Checkbox
        aria-label={`Take the ${label.toLowerCase()}`}
        checked={isTaken}
        onCheckedChange={onTake}
        className="mt-0.5"
      />
      {label}
    </span>
    <Value
      value={now}
      className={cn(
        (isTaken || now === "") && "text-muted-foreground",
        isTaken && now !== "" && "line-through",
      )}
    />
    <ArrowRightIcon
      aria-hidden
      className={cn(
        "mt-2.5 size-4 transition-colors",
        isTaken ? "text-primary" : "text-muted-foreground/50",
      )}
    />
    <Value
      value={found}
      className={
        isTaken
          ? "bg-primary/10 dark:bg-primary/20"
          : "text-muted-foreground group-hover:bg-foreground/5"
      }
    />
  </label>
)

/** What stands in the middle of the dialog when there are no details to show. */
const Message = ({
  icon: Icon,
  iconClassName,
  text,
  hint,
  ...props
}: {
  icon: LucideIcon
  iconClassName?: string
  text: string
  hint?: string
  role?: "status" | "alert"
}): ReactElement => (
  <div {...props} className="flex flex-col items-center py-24 text-center">
    <Icon
      aria-hidden
      className={cn("mb-4 size-6 text-muted-foreground", iconClassName)}
      strokeWidth={1.5}
    />
    <p className="text-balance select-text">{text}</p>
    {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
  </div>
)

/** Everything inside the dialog, so that each time it opens is a new search. */
const LookUpContent = ({
  book,
  onTake,
  onClose,
}: {
  book: Book
  onTake: (values: Changes, cover: Picture | null) => void
  onClose: () => void
}): ReactElement => {
  const matches = useMatches(book)
  const foundCovers = useFoundCovers(book)
  // Undefined is the first one.
  const [pickedMatch, setPickedMatch] = useState<string>()
  const [choices, setChoices] = useState<Record<string, boolean>>({})
  // Undefined until the user picks. Null keeps the cover that the book has.
  const [pickedCover, setPickedCover] = useState<FoundCover | null>()
  const [brokenCovers, setBrokenCovers] = useState<ReadonlySet<string>>(
    new Set(),
  )
  const match =
    matches.results.find(({ id }) => id === pickedMatch) ?? matches.results[0]
  const findings = match?.findings ?? []
  // Nobody picks another book by accident.
  const isOther = pickedMatch === undefined && isOtherBook(findings)
  // What the book has already was chosen by somebody, and what a search finds is often another edition.
  const isTaken = ({ label, now }: Finding): boolean =>
    choices[label] ?? (now === "" && !isOther)
  const taken = findings.filter(isTaken)

  const matchCovers =
    match?.cover && book.coverType && !isOther ? [match.cover] : []
  const covers = (
    pickedMatch === undefined
      ? // In front, it would push the others away from under the pointer when it comes.
        [...foundCovers.results, ...matchCovers]
      : [...matchCovers, ...foundCovers.results]
  ).filter(({ address }) => !brokenCovers.has(address))
  const firstCover = book.coverKey
    ? null
    : (covers.find(({ isSure }) => isSure) ?? null)
  const chosenCover =
    pickedCover === undefined || (pickedCover && !covers.includes(pickedCover))
      ? firstCover
      : pickedCover
  const useText =
    findings.length === 0
      ? "Use cover"
      : textForUse(taken.length, chosenCover !== null)
  const hasChoices =
    findings.length > 0 || covers.length > 0 || matches.results.length > 1

  const failed = [matches, foundCovers].filter(
    ({ error, isFetching }) => error && !isFetching,
  )

  const renderCovers = (): ReactNode => {
    if (!book.coverType) return null
    // The match can have a cover too. Without this, "No covers found." would show before it is there.
    const isSearching =
      foundCovers.isFetching || (covers.length === 0 && matches.isFetching)
    if (covers.length > 0 || isSearching)
      return (
        <CoverChoice
          book={book}
          options={covers}
          isSearching={isSearching}
          chosen={chosenCover}
          onChoose={setPickedCover}
          onBroken={({ address }) =>
            setBrokenCovers((broken) => new Set(broken).add(address))
          }
        />
      )
    if (foundCovers.error)
      return (
        <p role="alert" className="text-xs text-destructive select-text">
          {reasonOf(foundCovers.error)}
        </p>
      )
    return <p className="text-xs text-muted-foreground">No covers found.</p>
  }

  const renderDetails = (): ReactNode => {
    if (!match) {
      if (matches.isFetching)
        // calibre says nothing until it is done, so there is no progress to show.
        return (
          <Message
            role="status"
            icon={Loader2Icon}
            iconClassName="animate-spin"
            text="Searching for details…"
            hint="This can take 20 seconds."
          />
        )
      if (matches.error)
        return (
          <Message
            role="alert"
            icon={TriangleAlertIcon}
            iconClassName="text-destructive"
            text={reasonOf(matches.error)}
          />
        )
      return (
        <Message
          icon={SearchXIcon}
          text="Nothing found for the details."
          hint="Check the title and the author, and search again."
        />
      )
    }
    return (
      <>
        <div
          className={`${COLUMNS} sticky top-0 z-10 h-13 items-center border-b border-border/60 bg-popover pt-2 text-xs font-medium`}
        >
          <span aria-hidden className="col-start-2 px-3">
            In the book now
          </span>
          <span className="col-start-4 flex items-center justify-between gap-2 pl-3">
            <span aria-hidden>Found online</span>
            <OtherMatches
              matches={matches.results}
              shown={match}
              isSearching={matches.isFetching}
              onShow={setPickedMatch}
            />
          </span>
        </div>
        {findings.length === 0 && (
          <Message
            icon={CircleCheckIcon}
            text="Nothing new found."
            hint="The book has all the details already."
          />
        )}
        <div className="divide-y divide-border/60">
          {findings.map((finding) => (
            <Row
              key={finding.label}
              finding={finding}
              isTaken={isTaken(finding)}
              onTake={(next) =>
                setChoices({ ...choices, [finding.label]: next })
              }
            />
          ))}
        </div>
      </>
    )
  }

  return (
    <>
      <DialogHeader>
        <DialogTitle
          title={book.name}
          className="line-clamp-2 leading-snug wrap-anywhere"
        >
          Look up “{book.name}”
        </DialogTitle>
        <DialogDescription>
          From Google, Open Library and Apple Books. What they find is often
          another edition.
        </DialogDescription>
      </DialogHeader>
      <div className="-mx-4 -mb-4 grid min-h-0 grid-cols-[12rem_minmax(0,1fr)] grid-rows-[minmax(0,1fr)] gap-6 border-t border-border/60 px-4 lg:grid-cols-[15rem_minmax(0,1fr)]">
        <div className="flex min-h-0 flex-col gap-3 overflow-y-clip pt-4 pb-4">
          <p className="text-xs font-medium">Cover</p>
          <ChosenCover book={book} chosen={chosenCover} />
          {renderCovers()}
        </div>
        <div
          // Without the scroll padding, the keyboard could reach a checkbox that the header covers.
          className="-mr-4 -ml-2 min-h-0 scroll-pt-14 scroll-pb-8 overflow-y-auto [mask-image:linear-gradient(to_top,transparent,black_1.5rem)] pr-4 pb-6 pl-2"
        >
          {renderDetails()}
        </div>
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          {matches.isFetching || hasChoices ? "Cancel" : "Close"}
        </Button>
        {failed.length > 0 && (
          <Button
            variant={hasChoices ? "outline" : "default"}
            onClick={() => {
              for (const search of failed) search.retry()
            }}
          >
            Try again
          </Button>
        )}
        {hasChoices && (
          <Button
            disabled={taken.length === 0 && !chosenCover}
            onClick={() => {
              onTake(
                Object.assign({}, ...taken.map(({ values }) => values)),
                // The small one is better than nothing.
                chosenCover && [chosenCover.address, chosenCover.preview],
              )
              onClose()
            }}
          >
            {useText}
          </Button>
        )}
      </DialogFooter>
    </>
  )
}

/** Shows what a search found beside what the book has. What the user takes is saved in the book. */
export const LookUpDialog = ({
  book,
  isOpen,
  onTake,
  onClose,
}: {
  book: Book | undefined
  isOpen: boolean
  onTake: (values: Changes, cover: Picture | null) => void
  onClose: () => void
}): ReactElement => (
  <Dialog open={isOpen} onOpenChange={onClose}>
    <DialogContent
      showCloseButton={false}
      className="flex max-h-[min(calc(100vh-2rem),50rem)] flex-col sm:max-w-[min(64rem,calc(100%-2rem))]"
    >
      {book && <LookUpContent book={book} onTake={onTake} onClose={onClose} />}
    </DialogContent>
  </Dialog>
)
