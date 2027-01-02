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
            placeholder={placeholder}
            readOnly={isReadOnly}
            onChange={({ target }) =>
              field.onChange(target.value.replace(/\s*\n\s*/g, " "))
            }
            onKeyDown={(event) => {
              if (event.key !== "Enter" || event.nativeEvent.isComposing) return
              event.preventDefault()
              event.currentTarget.form?.requestSubmit()
            }}
            className={cn(
              QUIET_FIELD,
              !isReadOnly && QUIET_HOVER,
              "min-h-0 resize-none overflow-hidden py-0.5",
              className,
            )}
          />
        </FormControl>
        <FormMessage />
      </FormItem>
    )}
  />
)
