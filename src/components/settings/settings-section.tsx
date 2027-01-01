import { type ReactElement, type ReactNode } from "react"

export const SettingsSection = ({
  title,
  description,
  action,
  children,
}: {
  title: string
  description?: string
  action?: ReactNode
  children?: ReactNode
}): ReactElement => (
  <section className="flex flex-col gap-4">
    <div className="flex items-start justify-between gap-6">
      <div className="flex min-w-0 flex-col gap-1">
        <h2 className="text-base font-medium wrap-anywhere text-foreground">
          {title}
        </h2>
        {description && (
          <p className="text-sm text-pretty wrap-anywhere text-muted-foreground">
            {description}
          </p>
        )}
      </div>
      {action && (
        <div className="flex min-h-6 shrink-0 items-center">{action}</div>
      )}
    </div>
    {children}
  </section>
)

/** One choice among a few. A Base UI tab marks the chosen one with `data-active`, and a radio with
 * `data-checked`, so the ring is written for both. */
export const SETTINGS_TILE =
  "rounded-xl bg-muted/30 text-left shadow-edge outline-none ring-1 ring-foreground/5 transition-all duration-150 ease-(--ease-spring) hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring data-active:not-focus-visible:ring-foreground/25 data-checked:not-focus-visible:ring-foreground/25"

export const SETTINGS_SURFACE = "rounded-xl bg-muted/30 shadow-edge"

export const SettingsIcon = ({
  children,
}: {
  children: ReactNode
}): ReactElement => (
  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
    {children}
  </span>
)

export const SettingsCard = ({
  children,
}: {
  children: ReactNode
}): ReactElement => (
  <div
    className={`${SETTINGS_SURFACE} flex flex-col divide-y divide-border/60`}
  >
    {children}
  </div>
)

export const SettingsRow = ({
  icon,
  title,
  description,
  action,
  children,
}: {
  icon?: ReactNode
  title: string
  description: string
  action?: ReactNode
  children?: ReactNode
}): ReactElement => (
  <div className="flex flex-col gap-3 p-4">
    <div className="flex flex-wrap items-center gap-4">
      {icon}
      <div className="flex min-w-36 flex-1 flex-col gap-0.5">
        <h3 className="text-sm font-medium wrap-anywhere text-foreground">
          {title}
        </h3>
        <p className="text-sm text-pretty wrap-anywhere text-muted-foreground">
          {description}
        </p>
      </div>
      {action && <div className="ml-auto shrink-0">{action}</div>}
    </div>
    {children}
  </div>
)
