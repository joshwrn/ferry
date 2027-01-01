const MAX_NAMES = 3

/** “A”, “B”, “C” and 4 more */
export const listNames = (names: string[]): string => {
  const shown = names
    .slice(0, MAX_NAMES)
    .map((name) => `“${name}”`)
    .join(", ")
  const more = names.length - MAX_NAMES
  return more > 0 ? `${shown} and ${more} more` : shown
}
