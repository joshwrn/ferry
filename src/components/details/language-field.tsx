import { useMemo, type ReactElement } from "react"
import type { Control } from "react-hook-form"

import type { DetailsValues } from "@/lib/details-values"
import { languageName, languagesWith } from "@/lib/languages"
import { cn } from "@/lib/utils"
import { QUIET_FIELD, QUIET_HOVER } from "@/components/details/quiet-field"
import { DETAIL_LABEL, DETAIL_ROW } from "@/components/details/text-field"
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
} from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"

const NO_LANGUAGE = "Not known"

/** The language of the book, by its name. */
export const LanguageField = ({
  control,
  current,
  isReadOnly,
}: {
  control: Control<DetailsValues>
  /** The code that the book has now. */
  current: string
  isReadOnly: boolean
}): ReactElement => {
  const items = useMemo(
    () => [
      { value: "", label: NO_LANGUAGE },
      ...languagesWith(current).map(({ code, name }) => ({
        value: code,
        label: name,
      })),
    ],
    [current],
  )

  return (
    <FormField
      control={control}
      name="language"
      render={({ field }) => (
        <FormItem className={DETAIL_ROW}>
          <FormLabel className={DETAIL_LABEL}>Language</FormLabel>
          {isReadOnly ? (
            // A read-only `Select` still opens its list.
            <FormControl>
              <Input
                readOnly
                className={QUIET_FIELD}
                placeholder={NO_LANGUAGE}
                value={field.value && languageName(field.value)}
              />
            </FormControl>
          ) : (
            <Select
              items={items}
              value={field.value}
              onValueChange={(language) => field.onChange(language ?? "")}
            >
              <FormControl>
                <SelectTrigger
                  ref={field.ref}
                  className={cn(
                    QUIET_FIELD,
                    QUIET_HOVER,
                    "min-w-0 dark:not-focus:hover:bg-foreground/5",
                  )}
                >
                  <SelectValue />
                </SelectTrigger>
              </FormControl>
              <SelectContent
                alignItemWithTrigger={false}
                className="max-h-[min(20rem,var(--available-height))]"
              >
                {items.map(({ value, label }) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </FormItem>
      )}
    />
  )
}
