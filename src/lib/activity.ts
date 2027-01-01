import type { Activity } from "@shared/domain"

const LABELS: Record<Activity["task"], string> = {
  add: "Adding books",
  send: "Sending",
  fillIn: "Filling in details",
}

export const labelOf = ({ task }: Activity): string => LABELS[task]

/** How far main is with what it does: "3 of 20". */
export const progressOf = ({ done, total }: Activity): string =>
  `${Math.min(done + 1, total).toLocaleString()} of ${total.toLocaleString()}`
