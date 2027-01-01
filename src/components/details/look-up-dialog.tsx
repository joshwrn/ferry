import { useState, type ReactElement, type ReactNode } from "react"
import { Loader2Icon } from "lucide-react"
import type { Book } from "@shared/domain"

import type { Changes } from "@/lib/details-values"
import type { Picture } from "@/lib/fit-cover"
import { useFoundCovers, type CoverOption } from "@/lib/found-covers"
import { isOtherBook, useFindings, type Finding } from "@/lib/look-up"
import { reasonOf } from "@/lib/reason"
import { CoverChoice } from "@/components/details/cover-choice"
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

const USE_TEXTS = ["Use details", "Use 1 detail"]

const COLUMNS = "grid grid-cols-[7rem_1fr_1fr] gap-x-4"

const Value = ({ value }: { value: string }): ReactElement =>
  value ? (
    <span dir="auto" className="line-clamp-6 wrap-anywhere whitespace-pre-line">
      {/* Without empty lines, or the dots for what is left out can stand alone on one. */}
      {value.replace(/\n+/g, "\n")}
    </span>
  ) : (
    <span className="text-muted-foreground">None</span>
  )

const Row = ({
  finding: { label, now, found },
  isTaken,
  onTake,
}: {
  finding: Finding
  isTaken: boolean
  onTake: (isTaken: boolean) => void
}): ReactElement => (
  <label className={`${COLUMNS} items-start py-3`}>
    <span className="flex items-center gap-2.5 text-muted-foreground">
      <Checkbox
        aria-label={`Take the ${label.toLowerCase()}`}
        checked={isTaken}
        onCheckedChange={onTake}
      />
      {label}
    </span>
    <Value value={now} />
    <Value value={found} />
  </label>
)

/** calibre says nothing until it is done, so there is no progress to show. */
const Searching = (): ReactElement => (
  <div role="status" className="flex flex-col items-center py-10 text-center">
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
  const { data, error, isFetching, refetch } = useFindings(book)
  const foundCovers = useFoundCovers(book)
  const [choices, setChoices] = useState<Record<string, boolean>>({})
  const [cover, setCover] = useState<CoverOption | null>()
  const findings = data?.details ?? []
  const isOther = isOtherBook(findings)
  // What the book has already was chosen by somebody, and what a search finds is often another edition.
  const isTaken = ({ label, now }: Finding): boolean =>
    choices[label] ?? (now === "" && !isOther)
  const taken = findings.filter(isTaken)

  const covers = book.coverType
    ? [
        ...(foundCovers.data ?? []),
        ...(data?.cover && !isOther ? [data.cover] : []),
      ]
    : []
  const chosenCover =
    cover === undefined ? (!book.coverKey && covers[0]) || null : cover
  const takenCount = taken.length + (chosenCover ? 1 : 0)
  const hasChoices = findings.length > 0 || covers.length > 0

  const renderCovers = (): ReactNode => {
    if (covers.length > 0)
      return (
        <CoverChoice
          book={book}
          options={covers}
          chosen={chosenCover}
          onChoose={setCover}
        />
      )
    // One spinner is enough.
    if (isFetching || !book.coverType) return null
    return (
      <p className="pb-4 text-muted-foreground">
        {foundCovers.isFetching && "Searching for covers…"}
        {foundCovers.error && reasonOf(foundCovers.error)}
        {foundCovers.data && "No other covers found."}
      </p>
    )
  }

  const renderDetails = (): ReactNode => {
    if (isFetching) return <Searching />
    if (error)
      return (
        <p role="alert" className="text-destructive select-text">
          {reasonOf(error)}
        </p>
      )
    if (!data)
      return (
        <p>
          Nothing found for the details. Check the title and the author, and
          search again.
        </p>
      )
    if (findings.length === 0)
      return <p>Nothing new found. The book has all the details already.</p>
    return (
      <>
        <div
          aria-hidden
          className={`${COLUMNS} pb-2 text-xs text-muted-foreground`}
        >
          <span className="col-start-2">Now</span>
          <span>Found</span>
        </div>
        <div className="divide-y divide-border/60 border-t border-border/60">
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
        <DialogTitle className="leading-snug wrap-anywhere">
          Look up “{book.name}”
        </DialogTitle>
        {hasChoices && (
          <DialogDescription>
            From Google, Open Library and Apple Books. What they find is often
            another edition.
          </DialogDescription>
        )}
      </DialogHeader>
      <div className="-mx-4 -mb-4 min-h-0 overflow-y-auto border-t border-border/60 [mask-image:linear-gradient(to_top,transparent,black_1.5rem)] px-4 pt-4 pb-6">
        {renderCovers()}
        {renderDetails()}
      </div>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          {isFetching || hasChoices ? "Cancel" : "Close"}
        </Button>
        {error && !isFetching && (
          <Button onClick={() => void refetch()}>Try again</Button>
        )}
        {hasChoices && (
          <Button
            disabled={takenCount === 0}
            onClick={() => {
              onTake(
                Object.assign({}, ...taken.map(({ values }) => values)),
                chosenCover?.picture ?? null,
              )
              onClose()
            }}
          >
            {chosenCover && takenCount === 1
              ? "Use cover"
              : (USE_TEXTS[takenCount] ?? `Use ${takenCount} details`)}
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
      className="flex max-h-[calc(100vh-2rem)] flex-col sm:max-w-2xl"
    >
      {book && <LookUpContent book={book} onTake={onTake} onClose={onClose} />}
    </DialogContent>
  </Dialog>
)
