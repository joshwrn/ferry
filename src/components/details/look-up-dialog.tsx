import { useState, type ReactElement, type ReactNode } from "react"
import { Loader2Icon } from "lucide-react"
import type { Book } from "@shared/domain"

import type { Changes } from "@/lib/details-values"
import { isOtherBook, useFindings, type Finding } from "@/lib/look-up"
import { reasonOf } from "@/lib/reason"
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

const Value = ({
  value,
  isPicture,
}: {
  value: string
  isPicture: boolean
}): ReactElement => {
  if (!value) return <span className="text-muted-foreground">None</span>
  if (isPicture)
    return (
      <img
        src={value}
        alt=""
        className="h-36 w-24 rounded-md object-cover shadow-edge"
      />
    )
  return (
    <span dir="auto" className="line-clamp-6 wrap-anywhere whitespace-pre-line">
      {/* Without empty lines, or the dots for what is left out can stand alone on one. */}
      {value.replace(/\n+/g, "\n")}
    </span>
  )
}

const Row = ({
  finding: { label, now, found, values },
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
    <Value value={now} isPicture={"cover" in values} />
    <Value value={found} isPicture={"cover" in values} />
  </label>
)

/** calibre says nothing until it is done, so there is no progress to show. */
const Searching = (): ReactElement => (
  <div role="status" className="flex flex-col items-center py-14 text-center">
    <Loader2Icon
      aria-hidden
      className="mb-4 size-6 animate-spin text-muted-foreground"
      strokeWidth={1.5}
    />
    <p>Searching Google and Open Library…</p>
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
  onTake: (values: Changes) => void
  onClose: () => void
}): ReactElement => {
  const { data: findings, error, isFetching, refetch } = useFindings(book)
  const [choices, setChoices] = useState<Record<string, boolean>>({})
  const hasFindings = findings != null && findings.length > 0
  const isOther = hasFindings && isOtherBook(findings)
  // What the book has already was chosen by somebody, and what a search finds is often another edition.
  const isTaken = ({ label, now }: Finding): boolean =>
    choices[label] ?? (now === "" && !isOther)
  const taken = (findings ?? []).filter(isTaken)

  const renderResult = (): ReactNode => {
    if (isFetching) return <Searching />
    if (error)
      return (
        <p role="alert" className="text-destructive select-text">
          {reasonOf(error)}
        </p>
      )
    if (!findings)
      return (
        <p>Nothing found. Check the title and the author, and search again.</p>
      )
    if (findings.length === 0)
      return <p>Nothing new found. The book has all of it already.</p>
    return (
      <>
        <div aria-hidden className={`${COLUMNS} text-xs text-muted-foreground`}>
          <span className="col-start-2">Now</span>
          <span>Found</span>
        </div>
        <div className="-mx-4 -mb-4 flex max-h-112 min-h-0 flex-col divide-y divide-border/60 overflow-y-auto border-t border-border/60 [mask-image:linear-gradient(to_top,transparent,black_1.5rem)] px-4 pb-6">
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
        {hasFindings && (
          <DialogDescription>
            From Google and Open Library. What they find is often another
            edition.
          </DialogDescription>
        )}
      </DialogHeader>
      {renderResult()}
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          {isFetching || hasFindings ? "Cancel" : "Close"}
        </Button>
        {error && !isFetching && (
          <Button onClick={() => void refetch()}>Try again</Button>
        )}
        {hasFindings && (
          <Button
            disabled={taken.length === 0}
            onClick={() => {
              onTake(Object.assign({}, ...taken.map(({ values }) => values)))
              onClose()
            }}
          >
            {USE_TEXTS[taken.length] ?? `Use ${taken.length} details`}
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
  onTake: (values: Changes) => void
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
