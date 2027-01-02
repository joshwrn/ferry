import type { ReactElement } from "react"
import type { Control } from "react-hook-form"
import type { Book } from "@shared/domain"

import type { DetailsValues } from "@/lib/details-values"
import { DescriptionField } from "@/components/details/description-field"
import { LanguageField } from "@/components/details/language-field"
import {
  DETAIL_LABEL,
  DETAIL_ROW,
  TextField,
} from "@/components/details/text-field"

/** What is below the cover and the title: what the book is about, and then the small details. */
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
    <DescriptionField {...field} />
    <div className="flex flex-col gap-0.5 border-t border-border/60 pt-3">
      <div className="flex items-start gap-4">
        <TextField
          {...field}
          name="series"
          label="Series"
          placeholder="None"
          className="min-w-0 flex-1"
        />
        <TextField
          {...field}
          name="seriesNumber"
          label="Number"
          placeholder={field.isReadOnly ? "" : "No."}
          isLabelHidden
          className="w-16 [&_input]:text-right"
        />
      </div>
      <TextField
        {...field}
        name="publisher"
        label="Publisher"
        placeholder="None"
      />
      <TextField {...field} name="year" label="Year" placeholder="None" />
      <LanguageField {...field} current={language ?? ""} />
      <TextField {...field} name="tags" label="Tags" placeholder="None" />
      {isbn && (
        <p className={`${DETAIL_ROW} h-8`}>
          <span className={DETAIL_LABEL}>ISBN</span>
          <span className="text-sm tabular-nums select-text">{isbn}</span>
        </p>
      )}
    </div>
  </>
)
