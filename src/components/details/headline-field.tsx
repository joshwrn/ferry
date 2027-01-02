import type { ReactElement } from "react"
import type { Control } from "react-hook-form"

import type { DetailsValues } from "@/lib/details-values"
import { cn } from "@/lib/utils"
import { QUIET_FIELD, QUIET_HOVER } from "@/components/details/quiet-field"
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Textarea } from "@/components/ui/textarea"

const toOneLine = (text: string): string => text.replace(/\s*\n\s*/g, " ")

/** The title or the authors, across the panel. It is a `Textarea` because a long title wraps, but it holds one
 * line of text, as an `Input` does. */
export const HeadlineField = ({
  control,
  name,
  label,
  placeholder,
  isReadOnly,
  className,
}: {
  control: Control<DetailsValues>
  name: "title" | "authors"
  label: string
  placeholder: string
  isReadOnly: boolean
  className: string
}): ReactElement => (
  <FormField
    control={control}
    name={name}
    render={({ field }) => (
      <FormItem className="gap-0.5">
        <FormLabel className="sr-only">{label}</FormLabel>
        <FormControl>
          <Textarea
            {...field}
            rows={1}
            dir="auto"
            // It asks for text, and this field takes none.
            placeholder={isReadOnly ? undefined : placeholder}
            readOnly={isReadOnly}
            onChange={({ target }) => {
              const line = toOneLine(target.value)
              if (line !== target.value) {
                // React would put the caret at the end.
                const caret = toOneLine(
                  target.value.slice(0, target.selectionStart),
                ).length
                target.value = line
                target.setSelectionRange(caret, caret)
              }
              field.onChange(line)
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }}
            className={cn(
              QUIET_FIELD,
              !isReadOnly && QUIET_HOVER,
              "min-h-0 resize-none overflow-hidden py-0.5 text-center",
              className,
            )}
          />
        </FormControl>
        <FormMessage />
      </FormItem>
    )}
  />
)
