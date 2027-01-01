/** What an error says to the user. Electron puts the name of the channel in front of an error from
 * main. */
export const reasonOf = (error: unknown): string =>
  error instanceof Error
    ? error.message.replace(
        /^Error invoking remote method '[^']*': (\w*Error: )?/,
        "",
      )
    : String(error)
