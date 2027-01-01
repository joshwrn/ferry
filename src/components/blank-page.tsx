import type { ReactElement, ReactNode } from "react"
import type { LucideIcon } from "lucide-react"

/** The middle of the page when there are no books to show. */
export const BlankPage = ({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon
  title: string
  description?: ReactNode
  children?: ReactNode
}): ReactElement => (
  <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 overflow-y-auto p-8 text-center">
    <Icon
      aria-hidden="true"
      className="size-8 shrink-0 text-muted-foreground"
      strokeWidth={1.25}
    />
    <div className="flex max-w-sm flex-col gap-1">
      <h1 className="text-lg font-medium text-balance wrap-anywhere">
        {title}
      </h1>
      {description && (
        <p className="text-sm text-pretty wrap-anywhere text-muted-foreground">
          {description}
        </p>
      )}
    </div>
    {children}
  </div>
)
