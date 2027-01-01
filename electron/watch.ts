import { watch } from "node:fs"

const SETTLE_TIME = 500

/** Calls back when something under a folder has changed and it is quiet again. Returns what stops it.
 * A folder that is not there is not watched. */
export const watchFolder = (
  folder: string,
  onChange: () => void,
): (() => void) => {
  let timer: NodeJS.Timeout | undefined
  const settle = (): void => {
    clearTimeout(timer)
    timer = setTimeout(onChange, SETTLE_TIME)
  }
  try {
    const watcher = watch(folder, { recursive: true }, settle)
    // The folder can go away while it is watched, as on a disk that is taken out.
    watcher.on("error", settle)
    return () => {
      clearTimeout(timer)
      watcher.close()
    }
  } catch {
    return () => {}
  }
}
