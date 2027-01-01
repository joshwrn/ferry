import { useEffect, useRef, useState, type RefObject } from "react"
import { flushSync } from "react-dom"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import type { Book, Shelf } from "@shared/domain"

import {
  detailsSchema,
  editOf,
  valuesOf,
  type Changes,
} from "@/lib/details-values"
import type { Picture } from "@/lib/fit-cover"
import { reasonOf } from "@/lib/reason"
import { fetchShelf } from "@/lib/shelf"
import { useLiveRef } from "@/lib/use-live-ref"
import { toast } from "@/components/ui/toast"

/** What the user changed in a book that they left, and why it could not be saved. */
export type UnsavedEdit = { changes: Changes; problem: string }

/** What the page can ask of the form that is open. */
export type DetailsHandle = {
  focus: () => void
  hasChanges: () => boolean
  /** Saves what has changed. False when it could not. */
  save: () => Promise<boolean>
  /** Drops what has changed. */
  discard: () => void
  /** What Escape does in the form: it drops what has changed. False when there is nothing to drop. */
  escape: () => boolean
  /** Looks for an unsaved edit of its book, and puts that back in its fields. */
  takeBack: () => void
  /** Puts values in the fields, as if the user had typed them. */
  fill: (changes: Changes) => void
  /** Makes the cover from a picture, as if the user had dropped it. */
  takePicture: (picture: Picture) => void
}

export type Editor = {
  isOpen: boolean
  /** Opens the panel, and puts the keyboard in it. */
  open: () => void
  /** Opens the panel, and leaves the keyboard with the books. */
  show: () => void
  /** Closes the panel, and gives the keyboard back to the book. */
  close: () => void
  /** What Escape does on the books: it drops what has changed, or else closes the panel. */
  escape: () => void
  panel: RefObject<HTMLDivElement | null>
  form: RefObject<DetailsHandle | null>
  /** Brings a book on the screen with its details. Null while there is no page with books. */
  showBook: RefObject<((id: number) => void) | null>
  /** Saves what has changed in the open book. False when it could not. */
  saveChanges: () => Promise<boolean>
  /** Writes changes into a book, and gives the book as it is then. */
  save: (book: Book, changes: Changes) => Promise<Book | null>
  /** Saves a book that the user has just left. When that fails, the edit is kept, and a toast says so. */
  saveAfterLeaving: (book: Book, changes: Changes) => void
  /** Gives back what could not be saved in a book, once. */
  takeUnsaved: (id: number) => UnsavedEdit | null
}

/** Marks a save, so that the window does not close while one is on its way. */
export const SAVE_KEY = ["save-details"]

const toastId = (id: number): string => `unsaved-${id}`

/** The panel with the details of the selected book, and the edits that are not in their books yet. */
export const useEditor = (shelf: Shelf | undefined): Editor => {
  const queryClient = useQueryClient()
  const [isOpen, setOpen] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const form = useRef<DetailsHandle>(null)
  const showBook = useRef<(id: number) => void>(null)
  const unsaved = useRef(new Map<number, UnsavedEdit>())
  const lastLeave = useRef<Promise<void>>(Promise.resolve())

  const save: Editor["save"] = async (book, changes) => {
    await window.api.updateBook(book.id, editOf(book, changes))
    const { books } = await fetchShelf(queryClient)
    return books.find(({ id }) => id === book.id) ?? null
  }

  const keep = async (book: Book, edit: UnsavedEdit): Promise<void> => {
    const older = unsaved.current.get(book.id)?.changes
    unsaved.current.set(book.id, {
      ...edit,
      changes: { ...older, ...edit.changes },
    })
    // The user can have come back to the book meanwhile.
    form.current?.takeBack()

    const { books } = await fetchShelf(queryClient)
    if (!unsaved.current.has(book.id)) return
    const isThere = books.some(({ id }) => id === book.id)
    if (!isThere) unsaved.current.delete(book.id)
    toast.add({
      id: toastId(book.id),
      type: "error",
      title: `“${book.name}” was not saved`,
      description: edit.problem,
      timeout: 0,
      ...(isThere && {
        actionProps: {
          children: "Show",
          onClick: () => showBook.current?.(book.id),
        },
      }),
    })
  }

  const leave = useMutation({
    mutationKey: SAVE_KEY,
    mutationFn: async ({ book, changes }: { book: Book; changes: Changes }) => {
      const values = { ...valuesOf(book), ...changes }
      try {
        const { error } = detailsSchema.safeParse(values)
        // What the book already lacked is no reason to lose the rest.
        if (error?.issues.some(({ path: [name] }) => String(name) in changes))
          throw new Error("One of its details is not right.")
        await save(book, changes)
      } catch (error) {
        await keep(book, { changes, problem: reasonOf(error) })
      }
    },
  })

  const isUnsaved = useLiveRef(
    (): boolean =>
      form.current?.hasChanges() ||
      queryClient.isMutating({ mutationKey: SAVE_KEY }) > 0 ||
      (shelf?.books.some(({ id }) => unsaved.current.has(id)) ?? false),
  )
  useEffect(() => {
    // Main then asks whether the window may close.
    const hold = (event: BeforeUnloadEvent): void => {
      if (isUnsaved.current()) event.preventDefault()
    }
    window.addEventListener("beforeunload", hold)
    return () => window.removeEventListener("beforeunload", hold)
  }, [isUnsaved])

  const close = (): void => {
    const hasKeyboard = panel.current?.contains(document.activeElement)
    flushSync(() => setOpen(false))
    if (hasKeyboard)
      document
        .querySelector<HTMLElement>('[data-book][tabindex="0"]')
        // The page has just scrolled to it. The focus would also scroll sideways, to where the panel still is.
        ?.focus({ preventScroll: true })
  }

  return {
    isOpen,
    open: () => {
      flushSync(() => setOpen(true))
      form.current?.focus()
    },
    show: () => setOpen(true),
    close,
    escape: () => {
      if (!form.current?.escape()) close()
    },
    panel,
    form,
    showBook,
    saveChanges: async () => {
      // The user can have closed the panel a moment ago, and that save is then still on its way.
      await lastLeave.current
      return form.current?.save() ?? true
    },
    save,
    saveAfterLeaving: (book, changes) => {
      lastLeave.current = leave.mutateAsync({ book, changes })
    },
    takeUnsaved: (id) => {
      const edit = unsaved.current.get(id) ?? null
      if (edit) toast.close(toastId(id))
      unsaved.current.delete(id)
      return edit
    },
  }
}
