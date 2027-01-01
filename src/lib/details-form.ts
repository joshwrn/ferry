import { useEffect, useRef } from "react"
import { zodResolver } from "@hookform/resolvers/zod"
import { useMutation } from "@tanstack/react-query"
import { useForm, type UseFormReturn } from "react-hook-form"
import type { Book } from "@shared/domain"

import {
  changesBetween,
  detailsSchema,
  isEmpty,
  valuesOf,
  type Changes,
  type DetailsValues,
} from "@/lib/details-values"
import { SAVE_KEY, type DetailsHandle, type Editor } from "@/lib/editor"
import { useNewCover, type NewCover } from "@/lib/new-cover"
import { reasonOf } from "@/lib/reason"
import { useLiveRef } from "@/lib/use-live-ref"

/** The form for the details of one book. Leaving the book or closing the panel saves what has changed. */
export const useDetailsForm = (
  book: Book,
  editor: Pick<Editor, "isOpen" | "save" | "saveAfterLeaving" | "takeUnsaved">,
): {
  form: UseFormReturn<DetailsValues>
  handle: Omit<DetailsHandle, "focus" | "escape">
  isSaving: boolean
  newCover: NewCover
} => {
  const saved = valuesOf(book)
  const form = useForm<DetailsValues>({
    resolver: zodResolver(detailsSchema),
    values: saved,
    resetOptions: { keepDirtyValues: true },
  })
  const hasLeft = useRef(false)

  const findChanges = (): Changes => changesBetween(saved, form.getValues())
  /** Shows these values as what the book has, and nothing as changed. */
  const startFrom = (values: DetailsValues): void =>
    form.reset(values, { keepDirtyValues: false })
  const type = (changes: Changes): void => {
    for (const [name, value] of Object.entries(changes))
      form.setValue(name as keyof Changes, value, { shouldDirty: true })
  }

  const newCover = useNewCover(book, hasLeft, (cover) => {
    if (hasLeft.current) editor.saveAfterLeaving(book, { cover })
    else type({ cover })
  })

  const update = useMutation({
    mutationKey: SAVE_KEY,
    mutationFn: async (): Promise<boolean> => {
      if (!(await form.trigger(undefined, { shouldFocus: true }))) return false
      const sent = form.getValues()
      try {
        const updated = await editor.save(book, changesBetween(saved, sent))
        const typedSince = changesBetween(sent, form.getValues())
        startFrom(valuesOf(updated ?? book))
        type(typedSince)
        return true
      } catch (error) {
        form.setError("root", { message: reasonOf(error) })
        return false
      }
    },
  })

  const takeBack = (): void => {
    const edit = editor.takeUnsaved(book.id)
    if (!edit) return
    // What the user has typed since then is newer.
    type({ ...edit.changes, ...findChanges() })
    void form.trigger().then((isRight) => {
      if (isRight) form.setError("root", { message: edit.problem })
    })
  }

  const arrive = useLiveRef(takeBack)
  const leave = useLiveRef((): void => {
    const changes = findChanges()
    if (!isEmpty(changes)) editor.saveAfterLeaving(book, changes)
  })
  const { isOpen } = editor
  useEffect(() => {
    // The form is still on the page while the panel slides out. A save at the end of that would come too late
    // for a Sync.
    if (!isOpen) return
    hasLeft.current = false
    arrive.current()
    return () => {
      hasLeft.current = true
      leave.current()
    }
  }, [isOpen, arrive, leave])

  return {
    form,
    handle: {
      hasChanges: () => !isEmpty(findChanges()),
      save: async () => isEmpty(findChanges()) || update.mutateAsync(),
      discard: () => {
        newCover.cancel()
        startFrom(saved)
      },
      takeBack,
      fill: type,
      takePicture: (picture) => {
        if (book.coverType) newCover.make(picture, book.coverType)
      },
    },
    isSaving: update.isPending,
    newCover,
  }
}
