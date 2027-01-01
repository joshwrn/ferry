import { useState, type ReactElement, type ReactNode } from "react"
import { ArrowRightIcon, Loader2Icon } from "lucide-react"
import type { Book } from "@shared/domain"

import type { Changes } from "@/lib/details-values"
import type { Picture } from "@/lib/fit-cover"
import { useFoundCovers, type CoverOption } from "@/lib/found-covers"
import { isOtherBook, useFindings, type Finding } from "@/lib/look-up"
import { reasonOf } from "@/lib/reason"
import { cn } from "@/lib/utils"
import { ChosenCover, CoverChoice } from "@/components/details/cover-choice"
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

/** calibre says nothing until it is done, so there is no progress to show. */
const Searching = (): ReactElement => (
  <div role="status" className="flex flex-col items-center py-24 text-center">
    <Loader2Icon
      aria-hidden
      className="mb-4 size-6 animate-spin text-muted-foreground"
      strokeWidth={1.5}
    />
    <p>Searching for details…</p>
    <p className="text-xs text-muted-foreground">
      This usually takes 10 to 20 seconds.
    </p>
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
  const foundDetails = useFindings(book)
  const { data, error, isFetching } = foundDetails
  const foundCovers = useFoundCovers(book)
  const [choices, setChoices] = useState<Record<string, boolean>>({})
  // Undefined until the user picks. Null keeps the cover that the book has.
  const [pickedCover, setPickedCover] = useState<CoverOption | null>()
  const [brokenCovers, setBrokenCovers] = useState<ReadonlySet<string>>(
    new Set(),
  )
  const findings = data?.details ?? []
  const isOther = isOtherBook(findings)
  // What the book has already was chosen by somebody, and what a search finds is often another edition.
  const isTaken = ({ label, now }: Finding): boolean =>
    choices[label] ?? (now === "" && !isOther)
  const taken = findings.filter(isTaken)

  const covers = [
    ...(foundCovers.data ?? []),
    // The covers from the websites go first, and would push this one away from under the pointer.
    ...(data?.cover && !isOther && foundCovers.isFetched ? [data.cover] : []),
  ].filter(({ id }) => !brokenCovers.has(id))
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
  const hasChoices = findings.length > 0 || covers.length > 0

  const failed = [foundDetails, foundCovers].filter(
    (search) => search.isError && !search.isFetching,
  )

  const renderCovers = (): ReactNode => {
    if (covers.length > 0)
      return (
        <CoverChoice
          book={book}
          options={covers}
          chosen={chosenCover}
          onChoose={setPickedCover}
          onBroken={({ id }) =>
            setBrokenCovers((broken) => new Set(broken).add(id))
          }
        />
      )
    if (!book.coverType) return null
    // calibre can find a cover too. Without this, "No covers found." would show before it is done.
    if (isFetching || foundCovers.isFetching)
      return (
        <p className="text-xs text-muted-foreground">Searching for covers…</p>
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
    if (isFetching) return <Searching />
    if (error)
      return (
        <p role="alert" className="pt-4 text-destructive select-text">
          {reasonOf(error)}
        </p>
      )
    if (!data)
      return (
        <p className="pt-4">
          Nothing found for the details. Check the title and the author, and
          search again.
        </p>
      )
    if (findings.length === 0)
      return (
        <p className="pt-4">
          Nothing new found. The book has all the details already.
        </p>
      )
    return (
      <>
        <div
          aria-hidden
          className={`${COLUMNS} sticky top-0 z-10 border-b border-border/60 bg-popover pt-4 pb-2 text-xs font-medium`}
        >
          <span className="col-start-2 px-3">In the book now</span>
          <span className="col-start-4 px-3">Found online</span>
        </div>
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
        {hasChoices && (
          <DialogDescription>
            From Google, Open Library and Apple Books. What they find is often
            another edition.
          </DialogDescription>
        )}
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
          {isFetching || hasChoices ? "Cancel" : "Close"}
        </Button>
        {failed.length > 0 && (
          <Button
            variant={hasChoices ? "outline" : "default"}
            onClick={() => {
              for (const search of failed) void search.refetch()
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
                chosenCover?.picture ?? null,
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

/** Shows what a search found beside what the book has. What the user takes goes in the form, and is saved
 * from there. */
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
