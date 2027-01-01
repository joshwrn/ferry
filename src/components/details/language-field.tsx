import { useMemo, type ReactElement } from "react"
import type { Control } from "react-hook-form"

import type { DetailsValues } from "@/lib/details-values"
import { languageName, languagesWith } from "@/lib/languages"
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
        <FormItem className="min-w-0 flex-1">
          <FormLabel className="text-xs text-muted-foreground">
            Language
          </FormLabel>
          {isReadOnly ? (
            // A read-only `Select` still opens its list.
            <FormControl>
              <Input
                readOnly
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
                <SelectTrigger ref={field.ref} className="w-full min-w-0">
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
