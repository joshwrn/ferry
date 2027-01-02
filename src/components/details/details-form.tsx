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
import { HeadlineField } from "@/components/details/headline-field"
import { CoverGlow } from "@/components/details/cover-glow"
import { CoverField } from "@/components/details/cover-field"
import { DetailFields } from "@/components/details/detail-fields"
import { ReadingProgress } from "@/components/details/reading-progress"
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
  /** What goes below the title, beside the cover. */
  children: ReactNode
}): ReactElement => {
  const { form, handle, isSaving, newCover } = useDetailsForm(book, editor)
  const escape = (): boolean => {
    if (!form.formState.isDirty && !newCover.isDownloading) return false
    // What is on its way into the book can no longer be dropped.
    if (!isSaving) handle.discard()
    return true
  }
  // A form that slides out has been left, and nobody may save it again or put an edit back in it.
  useImperativeHandle(editor.isOpen ? editor.form : null, () => ({
    ...handle,
    // At once, and not later as `setFocus` does, which would take the keyboard from a dialog that opens
    // after it.
    focus: () =>
      element.current?.querySelector<HTMLElement>("[name=title]")?.focus(),
    escape,
  }))
  const element = useRef<HTMLFormElement>(null)
  const scroller = useRef<HTMLDivElement>(null)
  const { control } = form
  const { errors, isDirty } = form.formState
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
    if (event.key === "Escape") {
      if (escape()) event.preventDefault()
    } else if (shortcutPressed(event.nativeEvent) === SHORTCUTS.save) {
      event.preventDefault()
      save()
    }
  }

  return (
    <Form {...form}>
      <form
        ref={element}
        noValidate
        aria-label={`Details of ${book.name}`}
        tabIndex={-1}
        className="has-cover-glow flex min-h-0 flex-1 flex-col outline-none"
        onKeyDown={pressKey}
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <CoverGlow book={book} newCover={cover} />
        <div
          ref={scroller}
          // The gutter is for scrollbars that are always there. One that comes as the description opens would
          // wrap its text anew.
          className="fade-top glow-timeline flex min-h-0 flex-1 scroll-pt-4 scroll-pb-3 [scrollbar-gutter:stable] flex-col gap-4 overflow-y-auto px-5 pt-5 pb-6"
        >
          <div className="flex gap-4">
            {coverType && !isReadOnly ? (
              <CoverField
                book={book}
                value={cover}
                isDownloading={newCover.isDownloading}
                onPicture={(picture) => void newCover.make(picture, coverType)}
              />
            ) : (
              <BookCover
                book={book}
                className="panel-cover self-start shadow-md"
              />
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-3">
              <div>
                <HeadlineField
                  control={control}
                  name="title"
                  label="Title"
                  placeholder="Title"
                  isReadOnly={isReadOnly}
                  className="text-lg leading-snug font-semibold"
                />
                <HeadlineField
                  control={control}
                  name="authors"
                  label="Authors"
                  placeholder="Author & Author"
                  isReadOnly={isReadOnly}
                  className="not-focus:text-muted-foreground"
                />
              </div>
              {children}
            </div>
          </div>
          {book.reading && <ReadingProgress reading={book.reading} />}
          {newCover.problem && (
            <p role="alert" className="text-xs text-pretty text-destructive">
              {newCover.problem}
            </p>
          )}
          {note && (
            <p className="text-xs text-pretty text-muted-foreground">{note}</p>
          )}
          <DetailFields book={book} control={control} isReadOnly={isReadOnly} />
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
