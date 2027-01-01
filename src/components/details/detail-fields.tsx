import type { ReactElement } from "react"
import type { Control } from "react-hook-form"
import type { Book } from "@shared/domain"

import type { DetailsValues } from "@/lib/details-values"
import { DescriptionField } from "@/components/details/description-field"
import { LanguageField } from "@/components/details/language-field"
import { TextField } from "@/components/details/text-field"

/** Every detail of a book, the ones that are needed most at the top. */
export const DetailFields = ({
  book: {
    details: { isbn, language },
  },
  ...field
}: {
  book: Book
  control: Control<DetailsValues>
  isReadOnly: boolean
}): ReactElement => (
  <>
    <TextField {...field} name="title" label="Title" />
    <TextField
      {...field}
      name="authors"
      label="Authors"
      placeholder="Terry Pratchett & Neil Gaiman"
    />
    <DescriptionField {...field} />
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
    <TextField {...field} name="publisher" label="Publisher" />
    <div className="flex gap-3">
      <LanguageField {...field} current={language ?? ""} />
      <TextField {...field} name="year" label="Year" className="w-18" />
    </div>
    <TextField
      {...field}
      name="tags"
      label="Tags"
      placeholder="Fantasy, Humour"
    />
    {isbn && (
      <p className="flex justify-between text-xs text-muted-foreground">
        ISBN
        <span className="text-foreground tabular-nums select-text">{isbn}</span>
      </p>
    )}
  </>
)
