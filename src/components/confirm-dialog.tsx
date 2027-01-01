import type { ReactElement } from "react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"

export type Question = {
  title: string
  description: string
  /** What the button that goes ahead says. */
  action: string
  onConfirm: () => void
}

/** Asks before something that cannot be taken back with one click. The `question` stays while the dialog
 * fades out. */
export const ConfirmDialog = ({
  isOpen,
  question,
  onClose,
}: {
  isOpen: boolean
  question: Question | null
  onClose: () => void
}): ReactElement => (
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
          {question?.title}
        </DialogTitle>
        <DialogDescription>{question?.description}</DialogDescription>
      </DialogHeader>
      <DialogFooter>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button
          variant="destructive"
          onClick={() => {
            question?.onConfirm()
            onClose()
          }}
        >
          {question?.action}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
)
