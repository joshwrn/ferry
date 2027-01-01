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

/** One detail of the book as text. */
export const TextField = ({
  control,
  name,
  label,
  placeholder,
  isReadOnly,
  className,
}: {
  control: Control<DetailsValues>
  name: keyof DetailsValues
  label: string
  placeholder?: string
  isReadOnly: boolean
  className?: string
}): ReactElement => (
  <FormField
    control={control}
    name={name}
    render={({ field }) => (
      <FormItem className={className}>
        <FormLabel className="text-xs text-muted-foreground">{label}</FormLabel>
        <FormControl>
          <Input
            {...field}
            dir="auto"
            // An example in a field that takes no text looks like a detail of the book.
            placeholder={isReadOnly ? undefined : placeholder}
            readOnly={isReadOnly}
            className="text-ellipsis"
          />
        </FormControl>
        <FormMessage />
      </FormItem>
    )}
  />
)
