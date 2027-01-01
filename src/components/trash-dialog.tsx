import type { ReactElement } from "react"
import { useMutation } from "@tanstack/react-query"
import type { Book } from "@shared/domain"

import { countBooks } from "@/lib/count-books"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

/** Asks before books go to the Trash. `books` stays while the dialog fades out. */
export const TrashDialog = ({
  isOpen,
  books,
  onTrash,
  onClose,
}: {
  isOpen: boolean
  books: Book[]
  /** The books are about to go. */
  onTrash: (books: Book[]) => void
  onClose: () => void
}): ReactElement => {
  const trash = useMutation({
    mutationFn: (ids: number[]) => window.api.trashBooks(ids),
  })
  const what =
    books.length === 1 ? `“${books[0]?.name}”` : countBooks(books.length)

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent
        showCloseButton={false}
        // The book that had the focus can be gone by then, and the keyboard would be lost.
        finalFocus={() =>
          document.querySelector<HTMLElement>('[data-book][tabindex="0"]')
        }
      >
        <DialogHeader>
          <DialogTitle className="leading-snug wrap-anywhere">
            Move {what} to the Trash?
          </DialogTitle>
          <DialogDescription>
            Nothing is lost until you empty the Trash.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={() => {
              onTrash(books)
              trash.mutate(books.map(({ id }) => id))
              onClose()
            }}
          >
            Move to Trash
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
