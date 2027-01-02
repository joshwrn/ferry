import type { ReactElement } from "react"
import type { Control } from "react-hook-form"

import type { DetailsValues } from "@/lib/details-values"
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { QUIET_FIELD, QUIET_HOVER } from "@/components/details/quiet-field"
import { cn } from "@/lib/utils"

/** A small detail: its name at the left, and its value beside it. */
export const DETAIL_ROW =
  "grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-0.5"
export const DETAIL_LABEL = "text-xs text-muted-foreground"

/** One detail of the book as text. */
export const TextField = ({
  control,
  name,
  label,
  placeholder,
  isReadOnly,
  isLabelHidden = false,
  className,
}: {
  control: Control<DetailsValues>
  name: keyof DetailsValues
  label: string
  placeholder?: string
  isReadOnly: boolean
  /** For a value that says enough beside the one before it. */
  isLabelHidden?: boolean
  className?: string
}): ReactElement => (
  <FormField
    control={control}
    name={name}
    render={({ field }) => (
      <FormItem className={cn(!isLabelHidden && DETAIL_ROW, className)}>
        <FormLabel className={isLabelHidden ? "sr-only" : DETAIL_LABEL}>
          {label}
        </FormLabel>
        <FormControl>
          <Input
            {...field}
            dir="auto"
            // An example in a field that takes no text looks like a detail of the book.
            placeholder={isReadOnly ? undefined : placeholder}
            readOnly={isReadOnly}
            className={cn(
              QUIET_FIELD,
              !isReadOnly && QUIET_HOVER,
              "text-ellipsis",
            )}
          />
        </FormControl>
        <FormMessage className={cn(!isLabelHidden && "col-start-2")} />
      </FormItem>
    )}
  />
)
