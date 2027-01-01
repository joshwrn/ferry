import {
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
} from "react"
import { useWatch } from "react-hook-form"
import type { Book } from "@shared/domain"

import { useDetailsForm } from "@/lib/details-form"
import type { Editor } from "@/lib/editor"
import { SHORTCUTS, shortcutPressed } from "@/lib/shortcuts"
import { BookCover } from "@/components/book-cover"
import { CoverField } from "@/components/details/cover-field"
import { DescriptionField } from "@/components/details/description-field"
import { MORE_NAMES, MoreFields } from "@/components/details/more-fields"
import { TextField } from "@/components/details/text-field"
import { Button } from "@/components/ui/button"
import { Form } from "@/components/ui/form"
import { Kbd } from "@/components/ui/kbd"

/** A field with its label and its message (`components/ui/form.tsx`). */
const FIELD = "[data-slot=form-item]"

/** Why the details cannot be changed, or null when they can. */
const whyReadOnly = ({ state, lock }: Book): string | null =>
  state === "onlyOnKindle" ? "Add it to your Library to change it." : lock

/** The details of one book, to read and to change. */
export const DetailsForm = ({
  book,
  editor,
  children,
}: {
  book: Book
  editor: Editor
  /** What goes between the cover and the fields. */
  children: ReactNode
}): ReactElement => {
  const { form, handle, isSaving, newCover } = useDetailsForm(book, editor)
  useImperativeHandle(editor.form, () => ({
    ...handle,
    // At once, and not later as `setFocus` does, which would take the keyboard from a dialog that opens
    // after it.
    focus: () =>
      element.current?.querySelector<HTMLElement>("[name=title]")?.focus(),
  }))
  const element = useRef<HTMLFormElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const { control } = form
  const { errors, isDirty, dirtyFields } = form.formState
  const cover = useWatch({ control, name: "cover" })

  const { coverType } = book
  const lock = whyReadOnly(book)
  const isReadOnly = lock !== null
  const note =
    coverType || lock
      ? lock
      : "The app can only change a cover that is a JPEG, a PNG or a WebP."

  useLayoutEffect(() => {
    // Save and Revert leave with the last change, and can take the keyboard along.
    if (!isDirty && document.activeElement === document.body)
      element.current?.focus()
  }, [isDirty])

  useLayoutEffect(() => {
    // The bar with Save and the messages take room, and would cover the field that the user is in.
    const focused = document.activeElement
    const field =
      focused?.closest(FIELD) ??
      element.current?.querySelector("[aria-invalid=true]")?.closest(FIELD)
    if (!field || !scroller.current) return
    if (field.clientHeight <= scroller.current.clientHeight) {
      void field.scrollIntoView({ block: "nearest" })
    } else if (errors.root && focused instanceof HTMLTextAreaElement) {
      // Its edges say nothing about where the user is. Chromium scrolls to the caret when a field takes the
      // focus, and after each letter.
      focused.blur()
      focused.focus()
    }
  }, [isDirty, Object.keys(errors).join()])

  const save = (): void => {
    if (!isSaving) void handle.save()
  }
  const pressKey = (event: KeyboardEvent): void => {
    if (event.defaultPrevented) return
    if (event.key === "Escape" && (isDirty || newCover.isDownloading)) {
      event.preventDefault()
      // What is on its way into the book can no longer be dropped.
      if (!isSaving) handle.discard()
    } else if (shortcutPressed(event.nativeEvent) === SHORTCUTS.save) {
      event.preventDefault()
      save()
    }
  }

  const field = { control, isReadOnly }
  return (
    <Form {...form}>
      <form
        ref={element}
        noValidate
        aria-label={`Details of ${book.name}`}
        tabIndex={-1}
        className="flex min-h-0 flex-1 flex-col outline-none"
        onKeyDown={pressKey}
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <div
          ref={scroller}
          // The gutter is for scrollbars that are always there. One that comes as the description opens would
          // wrap its text anew.
          className="flex min-h-0 flex-1 scroll-pt-4 scroll-pb-3 [scrollbar-gutter:stable] flex-col gap-4 overflow-y-auto [mask-image:linear-gradient(to_bottom,transparent,black_0.75rem)] px-5 pt-3 pb-6"
        >
          {coverType && !isReadOnly ? (
            <CoverField
              book={book}
              value={cover}
              isDownloading={newCover.isDownloading}
              problem={newCover.problem}
              onPicture={(picture) => newCover.make(picture, coverType)}
            />
          ) : (
            <BookCover book={book} className="w-36 self-center shadow-md" />
          )}
          {children}
          {note && (
            <p className="text-center text-xs text-pretty text-muted-foreground">
              {note}
            </p>
          )}
          <TextField {...field} name="title" label="Title" />
          <TextField
            {...field}
            name="authors"
            label="Authors"
            placeholder="Terry Pratchett & Neil Gaiman"
          />
          <div className="flex gap-3">
            <TextField
              {...field}
              name="series"
              label="Series"
              className="min-w-0 flex-1"
            />
            <TextField
              {...field}
              name="seriesNumber"
              label="Number"
              className="w-18"
            />
          </div>
          <DescriptionField {...field} />
          <MoreFields
            {...field}
            book={book}
            mustShow={MORE_NAMES.some((name) => dirtyFields[name])}
          />
        </div>
        {isDirty && (
          <div className="flex animate-in flex-col gap-2 border-t border-border/60 px-5 py-3 fade-in slide-in-from-bottom-2">
            {errors.root && (
              <p
                role="alert"
                className="text-xs text-pretty wrap-anywhere text-destructive select-text"
              >
                {errors.root.message}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <Button
                variant="ghost"
                disabled={isSaving}
                onClick={handle.discard}
              >
                Revert
              </Button>
              <Button
                type="submit"
                disabled={isSaving}
                // A save that fails then leaves the keyboard here.
                focusableWhenDisabled
                className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
              >
                {isSaving ? "Saving…" : "Save"}
                <Kbd
                  keys={SHORTCUTS.save.keys}
                  className="rounded-full bg-black/15 text-primary-foreground"
                />
              </Button>
            </div>
          </div>
        )}
      </form>
    </Form>
  )
}
